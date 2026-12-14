// PROJ-12, PROJ-17 — FR-13, FR-15–FR-18, BR-01, BR-02, BR-27, BR-28
import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { db, type Islem } from '../db.js';
import { dogrula, idOku } from '../middleware/dogrula.js';
import { requireRole } from '../middleware/kimlik.js';
import { bildir } from '../services/eposta.js';
import { etiketKoduUret, gizliAd, kodBicimiUygun, kodDuzenle } from '../services/guvenlik.js';
import { bulunamadi, cakisma, gecersiz } from '../services/hata.js';
import { islemBaslat, kilitle, satilabilirStok } from '../services/islemler.js';
import { takipNoSemasi, takipNoBosMu } from './kargo.js';

export const depoYollari = Router();
depoYollari.use(requireRole('DEPO'));

const kodSemasi = z.object({
  etiket_kodu: z.string('Etiket kodunu girin.').transform(kodDuzenle)
    .refine(kodBicimiUygun, 'Etiket kodu 12 harf veya rakamdan oluşmalıdır.'),
});

// --- Stok girişi (FR-13) ---

depoYollari.get('/varyantlar', async (_req, res) => {
  const varyantlar = await db.urunVaryant.findMany({
    include: { urun: { select: { ad: true, urun_durumu: true } } },
    orderBy: [{ urun: { ad: 'asc' } }, { renk: 'asc' }, { beden: 'asc' }],
  });
  const stok = await satilabilirStok(varyantlar.map((v) => v.varyant_id));
  res.json(varyantlar.map((v) => ({
    varyant_id: v.varyant_id,
    urun: v.urun.ad,
    urun_durumu: v.urun.urun_durumu,
    beden: v.beden,
    renk: v.renk,
    stok: stok.get(v.varyant_id) ?? 0,
  })));
});

/** Adet kadar parça ve benzersiz kod üretir; çok düşük olasılıklı çakışmada yeni kod dener (BR-01). */
export async function parcaUret(varyantId: number, adet: number, istemci: Islem = db): Promise<string[]> {
  const kodlar: string[] = [];
  while (kodlar.length < adet) {
    const adaylar = Array.from({ length: adet - kodlar.length }, etiketKoduUret);
    const eklenen = await istemci.urunBirimi.createManyAndReturn({
      data: adaylar.map((etiket_kodu) => ({ varyant_id: varyantId, etiket_kodu })),
      skipDuplicates: true,
      select: { etiket_kodu: true },
    });
    kodlar.push(...eklenen.map((e) => e.etiket_kodu));
  }
  return kodlar;
}

depoYollari.post('/stok', async (req, res) => {
  const v = dogrula(
    z.object({
      varyant_id: z.number('Ürün, beden ve renk seçin.').int().positive(),
      adet: z.number('Adet girin.').int('Adet tam sayı olmalıdır.').min(1, 'Adet en az 1 olmalıdır.').max(500, 'Tek seferde en fazla 500 parça eklenebilir.'),
    }),
    req.body,
  );
  const varyant = await db.urunVaryant.findUnique({ where: { varyant_id: v.varyant_id }, include: { urun: true } });
  if (!varyant) throw bulunamadi('Varyant bulunamadı.');
  const kodlar = await db.$transaction((tx) => parcaUret(v.varyant_id, v.adet, tx));
  res.status(201).json({ urun: varyant.urun.ad, beden: varyant.beden, renk: varyant.renk, kodlar });
});

/** Etiketleri yeniden listelemek için depodaki parçaların kodları. */
depoYollari.get('/varyantlar/:id/parcalar', async (req, res) => {
  const parcalar = await db.urunBirimi.findMany({
    where: { varyant_id: idOku(req), birim_durumu: 'DEPODA' },
    select: { birim_id: true, etiket_kodu: true, olusturma_tarihi: true },
    orderBy: { birim_id: 'asc' },
  });
  res.json(parcalar);
});

// --- Sipariş hazırlama (FR-16–FR-18) ---

depoYollari.get('/siparisler', async (_req, res) => {
  const siparisler = await db.siparis.findMany({
    where: { siparis_tipi: 'MAGAZA', siparis_durumu: 'ODENDI' },
    include: {
      alici: { select: { ad: true, soyad: true } },
      kalemler: {
        include: { varyant: { include: { urun: { select: { ad: true } } } }, birim: { select: { etiket_kodu: true } } },
        orderBy: { kalem_id: 'asc' },
      },
    },
    orderBy: [{ odeme_tarihi: 'asc' }, { siparis_id: 'asc' }],
  });
  res.json(siparisler.map((s) => ({
    siparis_id: s.siparis_id,
    alici: gizliAd(s.alici),
    teslimat_adresi: s.teslimat_adresi,
    odeme_tarihi: s.odeme_tarihi,
    kalemler: s.kalemler.map((k) => ({
      kalem_id: k.kalem_id,
      urun: k.varyant.urun.ad,
      beden: k.varyant.beden,
      renk: k.varyant.renk,
      etiket_kodu: k.birim?.etiket_kodu ?? null,
    })),
  })));
});

const kalemDahil = { varyant: { include: { urun: true } }, siparis: true } satisfies Prisma.SiparisKalemiInclude;

async function hazirlanacakKalem(tx: Islem, kalemId: number) {
  const on = await tx.siparisKalemi.findUnique({ where: { kalem_id: kalemId }, select: { siparis_id: true } });
  if (!on) throw bulunamadi('Sipariş kalemi bulunamadı.');
  await kilitle(tx, 'siparis', on.siparis_id);
  const kalem = await tx.siparisKalemi.findUniqueOrThrow({ where: { kalem_id: kalemId }, include: kalemDahil });
  if (kalem.siparis.siparis_tipi !== 'MAGAZA') throw gecersiz('Bu sipariş depodan hazırlanmaz.');
  if (kalem.siparis.siparis_durumu !== 'ODENDI') throw cakisma('Sipariş kargoya verildiği için parçaları değiştirilemez.');
  return kalem;
}

// FR-17, BR-02
depoYollari.post('/kalemler/:id/bagla', async (req, res) => {
  const { etiket_kodu } = dogrula(kodSemasi, req.body);
  await islemBaslat(async (tx) => {
    const kalem = await hazirlanacakKalem(tx, idOku(req));
    if (kalem.birim_id) throw cakisma('Bu kaleme zaten bir parça bağlı. Önce bağlantıyı geri alın.');
    const birim = await tx.urunBirimi.findUnique({
      where: { etiket_kodu },
      include: { varyant: { include: { urun: true } } },
    });
    if (!birim) throw gecersiz('Bu etiket kodu sistemde kayıtlı değil.');
    await kilitle(tx, 'urun_birimi', birim.birim_id);
    if (birim.varyant_id !== kalem.varyant_id) {
      const { urun, beden, renk } = birim.varyant;
      throw gecersiz(`Yanlış parça: bu kod ${urun.ad} (${beden} / ${renk}) ürününe ait.`, 'YANLIS_VARYANT');
    }
    const { count } = await tx.urunBirimi.updateMany({
      where: { birim_id: birim.birim_id, birim_durumu: 'DEPODA' },
      data: { birim_durumu: 'SEVKIYATTA' },
    });
    if (!count) throw cakisma('Bu parça depoda değil; başka bir siparişe bağlanmış veya satılmış.', 'DEPODA_DEGIL');
    await tx.siparisKalemi.update({ where: { kalem_id: kalem.kalem_id }, data: { birim_id: birim.birim_id } });
  });
  res.json({ mesaj: 'Parça siparişe bağlandı.' });
});

// BR-28
depoYollari.delete('/kalemler/:id/bagla', async (req, res) => {
  await islemBaslat(async (tx) => {
    const kalem = await hazirlanacakKalem(tx, idOku(req));
    if (!kalem.birim_id) throw cakisma('Bu kaleme bağlı bir parça yok.');
    await tx.siparisKalemi.update({ where: { kalem_id: kalem.kalem_id }, data: { birim_id: null } });
    await tx.urunBirimi.update({ where: { birim_id: kalem.birim_id }, data: { birim_durumu: 'DEPODA' } });
  });
  res.json({ mesaj: 'Parça depoya geri alındı.' });
});

// FR-18
depoYollari.post('/siparisler/:id/kargo', async (req, res) => {
  const { takip_no } = dogrula(z.object({ takip_no: takipNoSemasi }), req.body);
  const id = idOku(req);
  const aliciId = await islemBaslat(async (tx) => {
    await kilitle(tx, 'siparis', id);
    const s = await tx.siparis.findUnique({ where: { siparis_id: id }, include: { kalemler: true } });
    if (!s || s.siparis_tipi !== 'MAGAZA') throw bulunamadi('Sipariş bulunamadı.');
    if (s.siparis_durumu !== 'ODENDI') throw cakisma('Bu sipariş zaten kargoya verildi.');
    const eksik = s.kalemler.filter((k) => !k.birim_id).length;
    if (eksik) throw gecersiz(`Önce ${eksik} ürüne parça bağlayın.`, 'EKSIK_PARCA');
    await takipNoBosMu(tx, takip_no);
    await tx.siparis.update({
      where: { siparis_id: id },
      data: { siparis_durumu: 'KARGODA', kargo_takip_no: takip_no, kargo_tarihi: new Date() },
    });
    return s.alici_id;
  });
  await bildir(aliciId, `Siparişiniz kargoda (#${id})`, `#${id} numaralı siparişiniz kargoya verildi. Takip numarası: ${takip_no}`);
  res.json({ mesaj: 'Sipariş kargoya verildi.' });
});
