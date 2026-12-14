// PROJ-18 — FR-18, SRS 2.4: kargo firmasının teslim bildirimi
import { Router } from 'express';
import { z } from 'zod';
import { db, type Islem } from '../db.js';
import { dogrula } from '../middleware/dogrula.js';
import { requireRole } from '../middleware/kimlik.js';
import { ortam } from '../ortam.js';
import { bildir } from '../services/eposta.js';
import { gizliEsit } from '../services/guvenlik.js';
import { bulunamadi, cakisma, gecersiz, oturumYok, yetkisiz } from '../services/hata.js';
import { islemBaslat, kilitle } from '../services/islemler.js';

export const takipNoSemasi = z.string('Kargo takip numarası zorunludur.').trim().toUpperCase()
  .regex(/^[A-Z0-9-]{6,30}$/, 'Kargo takip numarası 6–30 harf, rakam veya tireden oluşmalıdır.');

/** Teslim bildirimi takip numarasıyla eşleştiği için aynı numara iki gönderide kullanılamaz. */
export async function takipNoBosMu(tx: Islem, takipNo: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${takipNo}))`;
  const [s, i] = await Promise.all([
    tx.siparis.count({ where: { kargo_takip_no: takipNo } }),
    tx.iadeTalebi.count({ where: { iade_kargo_takip_no: takipNo } }),
  ]);
  if (s + i) throw cakisma('Bu kargo takip numarası başka bir gönderide kullanılmış.');
}

/** Gönderiyi teslim edilmiş olarak işler. Aynı bildirim tekrar gelirse sonuç değişmez. */
export async function teslimEdildi(takipNo: string, teslimTarihi: Date) {
  const siparis = await db.siparis.findFirst({ where: { kargo_takip_no: takipNo }, select: { siparis_id: true } });
  if (siparis) return siparisTeslim(siparis.siparis_id, teslimTarihi);

  const iade = await db.iadeTalebi.findFirst({ where: { iade_kargo_takip_no: takipNo }, include: { siparis: true } });
  if (!iade) throw bulunamadi('Bu takip numarasına ait gönderi bulunamadı.');
  const { count } = await db.iadeTalebi.updateMany({
    where: { iade_id: iade.iade_id, iade_durumu: 'URUN_YOLDA', urun_teslim_tarihi: null },
    data: { urun_teslim_tarihi: teslimTarihi },
  });
  if (count) {
    await bildir(
      iade.siparis.satici_id!,
      `İade edilen ürün size ulaştı (#${iade.siparis_id})`,
      'Satıcı panelinizden ürünün etiket kodunu girerek iadeyi tamamlayın.',
    );
  }
  return { tur: 'IADE', id: iade.iade_id };
}

async function siparisTeslim(id: number, teslimTarihi: Date) {
  const s = await islemBaslat(async (tx) => {
    await kilitle(tx, 'siparis', id);
    const siparis = await tx.siparis.findUniqueOrThrow({ where: { siparis_id: id }, include: { kalemler: true } });
    if (siparis.siparis_durumu !== 'KARGODA') {
      if (siparis.teslim_tarihi) return null;
      throw cakisma('Bu sipariş kargoda değil.');
    }
    if (siparis.kargo_tarihi && teslimTarihi < siparis.kargo_tarihi) {
      throw gecersiz('Teslim tarihi kargoya veriliş tarihinden önce olamaz.');
    }
    await tx.siparis.update({
      where: { siparis_id: id },
      data: { siparis_durumu: 'TESLIM_EDILDI', teslim_tarihi: teslimTarihi },
    });
    // Mağaza siparişinde sahiplik teslimatla geçer; ikinci elde kod onayı beklenir (BR-02, BR-18).
    if (siparis.siparis_tipi === 'MAGAZA') {
      await tx.urunBirimi.updateMany({
        where: { birim_id: { in: siparis.kalemler.map((k) => k.birim_id!) } },
        data: { birim_durumu: 'MUSTERIDE', sahip_id: siparis.alici_id },
      });
    }
    return siparis;
  });
  if (s) {
    await bildir(
      s.alici_id,
      `Siparişiniz teslim edildi (#${id})`,
      s.siparis_tipi === 'MAGAZA'
        ? 'Ürünleriniz Gardırobum sayfanıza eklendi.'
        : 'Ürünün etiketindeki kodu Siparişlerim sayfasından girerek teslimatı onaylayın.',
    );
  }
  return { tur: 'SIPARIS', id };
}

export const entegrasyonYollari = Router();

entegrasyonYollari.post('/cargo/delivered', async (req, res) => {
  const anahtar = req.get('x-kargo-anahtari') ?? '';
  if (!gizliEsit(anahtar, ortam.KARGO_ANAHTARI)) throw oturumYok('Kargo anahtarı geçersiz.');
  const v = dogrula(
    z.object({ takip_no: takipNoSemasi, teslim_tarihi: z.coerce.date('Teslim tarihi geçersiz.').optional() }),
    req.body,
  );
  const tarih = v.teslim_tarihi ?? new Date();
  if (tarih > new Date()) throw gecersiz('Teslim tarihi gelecekte olamaz.');
  res.json(await teslimEdildi(v.takip_no, tarih));
});

// Yalnızca demo: gerçek kargo firmasının göndereceği bildirimi taklit eder.
export const kargoSimulasyonYollari = Router();
kargoSimulasyonYollari.use((_req, _res, next) => {
  if (!ortam.KARGO_SIMULASYONU) throw yetkisiz('Kargo simülasyonu bu ortamda kapalı.');
  next();
}, requireRole('DEPO'));

kargoSimulasyonYollari.get('/yoldakiler', async (_req, res) => {
  const [siparisler, iadeler] = await Promise.all([
    db.siparis.findMany({
      where: { siparis_durumu: 'KARGODA' },
      select: { siparis_id: true, siparis_tipi: true, kargo_takip_no: true, kargo_tarihi: true },
      orderBy: { kargo_tarihi: 'asc' },
    }),
    db.iadeTalebi.findMany({
      where: { iade_durumu: 'URUN_YOLDA', iade_kargo_takip_no: { not: null }, urun_teslim_tarihi: null },
      select: { iade_id: true, siparis_id: true, iade_kargo_takip_no: true },
    }),
  ]);
  res.json([
    ...siparisler.map((s) => ({ tur: s.siparis_tipi, siparis_id: s.siparis_id, takip_no: s.kargo_takip_no, tarih: s.kargo_tarihi })),
    ...iadeler.map((i) => ({ tur: 'IADE', siparis_id: i.siparis_id, takip_no: i.iade_kargo_takip_no, tarih: null })),
  ]);
});

kargoSimulasyonYollari.post('/teslim', async (req, res) => {
  const { takip_no } = dogrula(z.object({ takip_no: takipNoSemasi }), req.body);
  res.json(await teslimEdildi(takip_no, new Date()));
});
