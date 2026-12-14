// PROJ-16, PROJ-26 — FR-25, FR-34, FR-35, BR-10, BR-11, BR-18, NFR-12, NFR-24
import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { dogrula, idOku } from '../middleware/dogrula.js';
import { kendiKaydi, requireRole } from '../middleware/kimlik.js';
import { bildir } from '../services/eposta.js';
import { gorselAdresi, gorselAl, gorselleriDenetle, gorselleriKaydet, gorselleriSil } from '../services/gorsel.js';
import { gizliAd, gizliEsit, kodBicimiUygun, kodDuzenle } from '../services/guvenlik.js';
import { bulunamadi, cakisma, gecersiz } from '../services/hata.js';
import { islemBaslat, kilitle, teslimatiOnayla } from '../services/islemler.js';
import { parametre } from '../services/parametre.js';
import { ekle, GUN } from '../services/zaman.js';
import { takipNoBosMu, takipNoSemasi } from './kargo.js';

export const siparisYollari = Router();
siparisYollari.use(requireRole('UYE'));

// Alanlar tek tek seçilir; etiket_kodu hiçbir üye yanıtına girmez (NFR-24).
export const siparisSecimi = {
  siparis_id: true,
  siparis_tipi: true,
  siparis_durumu: true,
  teslimat_adresi: true,
  kargo_takip_no: true,
  odeme_tarihi: true,
  kargo_tarihi: true,
  teslim_tarihi: true,
  onay_tarihi: true,
  kod_deneme_sayisi: true,
  satici_id: true,
  satici: { select: { ad: true, soyad: true } },
  odeme: { select: { tutar: true, kargo_ucreti: true, odeme_durumu: true } },
  kalemler: {
    select: {
      kalem_id: true,
      birim_fiyat: true,
      ilan_id: true,
      varyant: {
        select: {
          beden: true,
          renk: true,
          urun: { select: { urun_id: true, ad: true, gorseller: { orderBy: { sira: 'asc' }, take: 1, select: { dosya_yolu: true } } } },
        },
      },
    },
    orderBy: { kalem_id: 'asc' },
  },
  iadeler: {
    // ACIK durumundaki kayıt, uyuşmazlığa dönüşmemiş hatalı denemelerdir; alıcıya gösterilmez.
    where: { iade_durumu: { not: 'ACIK' } },
    select: {
      iade_id: true,
      iade_tipi: true,
      iade_durumu: true,
      karar_gerekcesi: true,
      karar_tarihi: true,
      iade_kargo_takip_no: true,
      urun_teslim_tarihi: true,
      iade_tutari: true,
      _count: { select: { gorseller: true } },
    },
    orderBy: { iade_id: 'desc' },
  },
} satisfies Prisma.SiparisSelect;

siparisYollari.get('/', async (req, res) => {
  const [siparisler, hak, onayGun] = await Promise.all([
    db.siparis.findMany({
      where: { alici_id: req.kullanici!.kullanici_id },
      select: siparisSecimi,
      orderBy: { siparis_id: 'desc' },
    }),
    parametre('KOD_DENEME_HAKKI'),
    parametre('TESLIM_ONAY_GUN'),
  ]);
  res.json(siparisler.map(({ satici, satici_id: _s, iadeler, kod_deneme_sayisi, ...s }) => ({
    ...s,
    satici: satici ? gizliAd(satici) : null,
    kalan_deneme: Math.max(0, hak - kod_deneme_sayisi),
    otomatik_onay:
      s.siparis_tipi === 'IKINCI_EL' && s.siparis_durumu === 'TESLIM_EDILDI' && s.teslim_tarihi
        ? ekle(s.teslim_tarihi, onayGun * GUN)
        : null,
    // Yalnızca gerçek uyuşmazlıklar (karara bağlanmış veya bekleyen) gösterilir.
    uyusmazlik: iadeler.map(({ _count, ...i }) => ({ ...i, fotograf_sayisi: _count.gorseller }))
      .find((i) => i.iade_durumu !== 'REDDEDILDI' || i.karar_tarihi) ?? null,
    kalemler: s.kalemler.map((k) => ({
      kalem_id: k.kalem_id,
      ilan_id: k.ilan_id,
      urun_id: k.varyant.urun.urun_id,
      ad: k.varyant.urun.ad,
      beden: k.varyant.beden,
      renk: k.varyant.renk,
      birim_fiyat: k.birim_fiyat,
      gorsel: k.varyant.urun.gorseller[0] ? gorselAdresi(k.varyant.urun.gorseller[0].dosya_yolu) : null,
    })),
  })));
});

async function siparisBul(id: number) {
  const s = await db.siparis.findUnique({ where: { siparis_id: id } });
  if (!s) throw bulunamadi('Sipariş bulunamadı.');
  return s;
}

/** FR-34, BR-10, BR-11 */
siparisYollari.post('/:id/teslimat-onayi', async (req, res) => {
  const id = idOku(req);
  const { etiket_kodu } = dogrula(
    z.object({
      etiket_kodu: z.string('Etiket kodunu girin.').transform(kodDuzenle)
        .refine(kodBicimiUygun, 'Etiket kodu 12 harf veya rakamdan oluşmalıdır.'),
    }),
    req.body,
  );
  kendiKaydi(req, (await siparisBul(id)).alici_id);
  const hak = await parametre('KOD_DENEME_HAKKI');

  const sonuc = await islemBaslat(async (tx) => {
    await kilitle(tx, 'siparis', id);
    const s = await tx.siparis.findUniqueOrThrow({
      where: { siparis_id: id },
      include: { kalemler: { include: { birim: true } }, iadeler: true },
    });
    if (s.siparis_tipi !== 'IKINCI_EL') throw gecersiz('Mağaza siparişlerinde kodla teslimat onayı yapılmaz.');
    if (s.siparis_durumu === 'TAMAMLANDI') throw cakisma('Bu siparişin teslimatı zaten onaylandı.');
    if (s.siparis_durumu !== 'TESLIM_EDILDI') throw cakisma('Kodu, ürün teslim edildikten sonra girebilirsiniz.');
    if (s.iadeler.some((i) => i.iade_durumu === 'ADMIN_INCELEMESINDE' || i.iade_durumu === 'URUN_YOLDA')) {
      throw cakisma('Bu sipariş için kod uyuşmazlığı açıldı; yönetici kararını bekleyin.');
    }
    const kalem = s.kalemler[0];
    if (gizliEsit(kalem.birim!.etiket_kodu, etiket_kodu)) {
      await teslimatiOnayla(tx, id);
      return { onay: true as const, satici: s.satici_id! };
    }

    const deneme = s.kod_deneme_sayisi + 1;
    await tx.siparis.update({ where: { siparis_id: id }, data: { kod_deneme_sayisi: deneme } });
    // VARSAYIM: ilk hatalı kodların saklanacağı başka alan olmadığından ilk hatada ACIK (taslak) kayıt açılır;
    // uyuşmazlık, son hakta ADMIN_INCELEMESINDE durumuna geçince doğar (acik-sorular.md S-16).
    const taslak = s.iadeler.find((i) => i.iade_durumu === 'ACIK' && i.iade_tipi === 'KOD_UYUSMAZLIGI');
    const kodlar = taslak?.girilen_kodlar ? `${taslak.girilen_kodlar},${etiket_kodu}` : etiket_kodu;
    const bitti = deneme >= hak;
    const veri = {
      girilen_kodlar: kodlar,
      iade_durumu: bitti ? ('ADMIN_INCELEMESINDE' as const) : ('ACIK' as const),
      gerekce: `Alıcı ${deneme} kez hatalı etiket kodu girdi.`,
      ...(bitti ? { acilis_tarihi: new Date() } : {}),
    };
    if (taslak) await tx.iadeTalebi.update({ where: { iade_id: taslak.iade_id }, data: veri });
    else {
      await tx.iadeTalebi.create({
        data: { siparis_id: id, kalem_id: kalem.kalem_id, iade_tipi: 'KOD_UYUSMAZLIGI', ...veri },
      });
    }
    return { onay: false as const, kalan: hak - deneme, satici: s.satici_id! };
  });

  if (sonuc.onay) {
    await bildir(sonuc.satici, `Teslimat onaylandı (#${id})`, 'Alıcı teslimatı onayladı. Hakedişiniz serbest bırakıldı.');
    res.json({ onaylandi: true, mesaj: 'Teslimat onaylandı. Ürün Gardırobum sayfanıza eklendi.' });
    return;
  }
  if (sonuc.kalan > 0) {
    throw gecersiz(`Kod, siparişteki ürünün koduyla eşleşmedi. Kalan deneme hakkınız: ${sonuc.kalan}.`, 'KOD_ESLESMEDI', { kalan: sonuc.kalan });
  }
  await bildir(sonuc.satici, `Kod uyuşmazlığı açıldı (#${id})`, 'Alıcının girdiği kodlar ürünle eşleşmedi. Sipariş yönetici incelemesinde; ödeme emanette bekliyor.');
  throw cakisma('Deneme hakkınız bitti ve kod uyuşmazlığı kaydı açıldı. Etiketin fotoğrafını yükleyin; ödemeniz emanette bekliyor.', 'KOD_UYUSMAZLIGI', { kalan: 0 });
});

/** BR-11: uyuşmazlığa etiket fotoğrafı */
siparisYollari.post('/:id/etiket-fotografi', gorselAl(3), async (req, res) => {
  const id = idOku(req);
  kendiKaydi(req, (await siparisBul(id)).alici_id);
  const dosyalar = gorselleriDenetle(req.files as Express.Multer.File[], 1, 3);
  const yollar = await gorselleriKaydet(dosyalar, true);
  try {
    await islemBaslat(async (tx) => {
      await kilitle(tx, 'siparis', id);
      const iade = await tx.iadeTalebi.findFirst({
        where: { siparis_id: id, iade_tipi: 'KOD_UYUSMAZLIGI', iade_durumu: 'ADMIN_INCELEMESINDE' },
        include: { _count: { select: { gorseller: true } } },
      });
      if (!iade) throw cakisma('Bu sipariş için incelemede olan bir kod uyuşmazlığı yok.');
      if (iade._count.gorseller + yollar.length > 3) throw gecersiz('Bir uyuşmazlığa en fazla 3 fotoğraf eklenebilir.');
      await tx.gorsel.createMany({
        data: yollar.map((dosya_yolu, i) => ({ dosya_yolu, sira: iade._count.gorseller + i, iade_id: iade.iade_id })),
      });
    });
  } catch (e) {
    await gorselleriSil(yollar);
    throw e;
  }
  res.status(201).json({ mesaj: 'Etiket fotoğrafı yüklendi.' });
});

/** BR-14: "alıcı haklı" kararında ürünün satıcıya geri gönderilmesi */
siparisYollari.post('/:id/iade-kargo', async (req, res) => {
  const id = idOku(req);
  const { takip_no } = dogrula(z.object({ takip_no: takipNoSemasi }), req.body);
  const s = await siparisBul(id);
  kendiKaydi(req, s.alici_id);
  await islemBaslat(async (tx) => {
    await kilitle(tx, 'siparis', id);
    const iade = await tx.iadeTalebi.findFirst({ where: { siparis_id: id, iade_durumu: 'URUN_YOLDA' } });
    if (!iade) throw cakisma('Bu sipariş için geri gönderilecek bir ürün yok.');
    if (iade.iade_kargo_takip_no) throw cakisma('İade kargo takip numarası zaten girildi.');
    await takipNoBosMu(tx, takip_no);
    await tx.iadeTalebi.update({ where: { iade_id: iade.iade_id }, data: { iade_kargo_takip_no: takip_no } });
  });
  await bildir(s.satici_id!, `Ürün size geri gönderildi (#${id})`, `İade kargo takip numarası: ${takip_no}`);
  res.json({ mesaj: 'İade kargo takip numarası kaydedildi.' });
});
