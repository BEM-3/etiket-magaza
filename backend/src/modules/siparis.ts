// PROJ-16, PROJ-26 — FR-25, FR-34, FR-35, BR-10, BR-11, BR-18, NFR-12, NFR-24
import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { db } from '../db.js';
import { requireRole } from '../middleware/kimlik.js';
import { gorselAdresi } from '../services/gorsel.js';
import { gizliAd } from '../services/guvenlik.js';
import { parametre } from '../services/parametre.js';
import { ekle, GUN } from '../services/zaman.js';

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
