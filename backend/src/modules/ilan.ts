// PROJ-19, PROJ-21–PROJ-24, PROJ-27 — FR-26–FR-32, FR-43, BR-03–BR-07, BR-19, BR-20, BR-30
import { Router } from 'express';
import { db, type Islem } from '../db.js';
import { requireRole } from '../middleware/kimlik.js';
import { gorselAdresi } from '../services/gorsel.js';
import { parametre } from '../services/parametre.js';
import { ekle, GUN } from '../services/zaman.js';

export const ilanYollari = Router();
export const gardiropYollari = Router();

/** Parçayı bu sahibe getiren sipariş kalemi: ödenen fiyat, teslim tarihi ve cayma bilgisi. */
async function edinmeKalemi(birimId: number, sahipId: number, istemci: Islem = db) {
  return istemci.siparisKalemi.findFirst({
    where: { birim_id: birimId, siparis: { alici_id: sahipId, siparis_durumu: { in: ['TESLIM_EDILDI', 'TAMAMLANDI'] } } },
    include: { siparis: true },
    orderBy: { siparis: { teslim_tarihi: 'desc' } },
  });
}

type Edinme = NonNullable<Awaited<ReturnType<typeof edinmeKalemi>>>;

/** BR-05: cayma süresinin bittiği an; feragat edilmişse veya ikinci elden alındıysa null. */
function caymaBitisi(k: Edinme, caymaGun: number, simdi = new Date()): Date | null {
  if (k.siparis.siparis_tipi !== 'MAGAZA' || k.cayma_feragat_tarihi || !k.siparis.teslim_tarihi) return null;
  const bitis = ekle(k.siparis.teslim_tarihi, caymaGun * GUN);
  return bitis > simdi ? bitis : null;
}

// --- Gardırobum (FR-26, NFR-24) ---

gardiropYollari.get('/', requireRole('UYE'), async (req, res) => {
  const sahipId = req.kullanici!.kullanici_id;
  const caymaGun = await parametre('CAYMA_GUN');
  // etiket_kodu bilinçli olarak seçilmez.
  const birimler = await db.urunBirimi.findMany({
    where: { sahip_id: sahipId },
    select: {
      birim_id: true,
      birim_durumu: true,
      varyant: {
        select: {
          beden: true,
          renk: true,
          urun: { select: { ad: true, gorseller: { orderBy: { sira: 'asc' }, take: 1, select: { dosya_yolu: true } } } },
        },
      },
      ilanlar: { where: { ilan_durumu: { in: ['YAYINDA', 'REZERVE', 'SATILDI'] } }, select: { ilan_id: true, ilan_durumu: true }, orderBy: { ilan_id: 'desc' }, take: 1 },
    },
    orderBy: { birim_id: 'desc' },
  });
  res.json(await Promise.all(birimler.map(async (b) => {
    const k = await edinmeKalemi(b.birim_id, sahipId);
    return {
      birim_id: b.birim_id,
      birim_durumu: b.birim_durumu,
      ad: b.varyant.urun.ad,
      beden: b.varyant.beden,
      renk: b.varyant.renk,
      gorsel: b.varyant.urun.gorseller[0] ? gorselAdresi(b.varyant.urun.gorseller[0].dosya_yolu) : null,
      alis_fiyati: k?.birim_fiyat ?? null,
      teslim_tarihi: k?.siparis.teslim_tarihi ?? null,
      kaynak: k?.siparis.siparis_tipi ?? null,
      cayma_bitis: k ? caymaBitisi(k, caymaGun) : null,
      ilan_id: b.birim_durumu === 'ILANDA' ? (b.ilanlar[0]?.ilan_id ?? null) : null,
    };
  })));
});
