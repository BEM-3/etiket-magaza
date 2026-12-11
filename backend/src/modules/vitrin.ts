// PROJ-11 — FR-10, FR-12
import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { dogrula, idOku } from '../middleware/dogrula.js';
import { DURUMLAR, DURUM_TANIMLARI, guncelFiyat } from '../services/fiyat.js';
import { gorselAdresi } from '../services/gorsel.js';
import { bulunamadi } from '../services/hata.js';
import { satilabilirStok } from '../services/islemler.js';
import { parametre } from '../services/parametre.js';

export const vitrinYollari = Router();

const cokluMetin = z.string().optional().transform((s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 30) : []));
const fiyat = z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number('Fiyat bir sayı olmalıdır.').min(0, 'Fiyat negatif olamaz.').optional());

const sorguSemasi = z.object({
  tur: z.enum(['yeni', 'ikinci_el']).default('yeni'),
  q: z.string().trim().max(80).default(''),
  kategori_id: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().int().positive().optional()),
  beden: cokluMetin,
  renk: cokluMetin,
  durum: cokluMetin,
  min: fiyat,
  max: fiyat,
  sayfa: z.coerce.number().int().min(1).default(1),
});

const SAYFA_BOYU = 24;

/** Kategorinin kendisi ve tüm alt kategorileri. */
async function altAgac(kokId: number): Promise<number[]> {
  const hepsi = await db.kategori.findMany({ select: { kategori_id: true, ust_kategori_id: true } });
  const sonuc = [kokId];
  for (let i = 0; i < sonuc.length; i++) {
    for (const k of hepsi) if (k.ust_kategori_id === sonuc[i]) sonuc.push(k.kategori_id);
  }
  return sonuc;
}

/** Türkçe büyük/küçük harf (İ/i, I/ı) veritabanı yerel ayarından bağımsız eşleşsin diye arama burada yapılır. */
async function aramaSonucu(q: string): Promise<number[]> {
  const kucuk = (s: string) => s.toLocaleLowerCase('tr-TR');
  const urunler = await db.urun.findMany({ select: { urun_id: true, ad: true, aciklama: true } });
  return urunler.filter((u) => kucuk(`${u.ad} ${u.aciklama}`).includes(kucuk(q))).map((u) => u.urun_id);
}

vitrinYollari.get('/filtreler', async (_req, res) => {
  const [kategoriler, varyantlar] = await Promise.all([
    db.kategori.findMany({ orderBy: { kategori_id: 'asc' } }),
    db.urunVaryant.findMany({ distinct: ['beden', 'renk'], select: { beden: true, renk: true } }),
  ]);
  const sira = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'STD'];
  const bedenSirasi = (b: string) => (sira.includes(b) ? sira.indexOf(b) : 100 + (Number(b) || 0));
  res.json({
    kategoriler,
    bedenler: [...new Set(varyantlar.map((v) => v.beden))].sort((a, b) => bedenSirasi(a) - bedenSirasi(b)),
    renkler: [...new Set(varyantlar.map((v) => v.renk))].sort((a, b) => a.localeCompare(b, 'tr')),
    durumlar: DURUMLAR.map((d) => ({ kod: d, ...DURUM_TANIMLARI[d] })),
    kurallar: {
      kargo_ucretsiz_esik: await parametre('KARGO_UCRETSIZ_ESIK'),
      varyant_max_adet: await parametre('VARYANT_MAX_ADET'),
      rezervasyon_dakika: await parametre('REZERVASYON_DAKIKA'),
    },
  });
});

vitrinYollari.get('/', async (req, res) => {
  const f = dogrula(sorguSemasi, req.query);
  const urunKosulu: Prisma.UrunWhereInput = {
    ...(f.kategori_id ? { kategori_id: { in: await altAgac(f.kategori_id) } } : {}),
    ...(f.q ? { urun_id: { in: await aramaSonucu(f.q) } } : {}),
  };
  const varyantKosulu: Prisma.UrunVaryantWhereInput = {
    ...(f.beden.length ? { beden: { in: f.beden } } : {}),
    ...(f.renk.length ? { renk: { in: f.renk } } : {}),
  };

  if (f.tur === 'yeni') {
    const urunler = await db.urun.findMany({
      where: { ...urunKosulu, urun_durumu: 'SATISTA', varyantlar: { some: varyantKosulu } },
      include: { gorseller: { orderBy: { sira: 'asc' }, take: 1 }, varyantlar: true, kategori: true },
      orderBy: { olusturma_tarihi: 'desc' },
    });
    const simdi = new Date();
    // Geçerli fiyat tarihe bağlı olduğu için fiyat süzmesi hesaplanan değer üzerinden yapılır.
    const uygun = urunler
      .map((u) => ({ u, guncel: guncelFiyat(u, simdi) }))
      .filter(({ guncel }) => (f.min === undefined || guncel.gte(f.min)) && (f.max === undefined || guncel.lte(f.max)));
    const dilim = uygun.slice((f.sayfa - 1) * SAYFA_BOYU, f.sayfa * SAYFA_BOYU);
    const stok = await satilabilirStok(dilim.flatMap(({ u }) => u.varyantlar.map((v) => v.varyant_id)));
    res.json({
      toplam: uygun.length,
      sayfa_boyu: SAYFA_BOYU,
      kayitlar: dilim.map(({ u, guncel }) => ({
        tur: 'yeni',
        id: u.urun_id,
        ad: u.ad,
        kategori: u.kategori.ad,
        fiyat: guncel,
        eski_fiyat: guncel.lt(u.katalog_fiyati) ? u.katalog_fiyati : null,
        gorsel: u.gorseller[0] ? gorselAdresi(u.gorseller[0].dosya_yolu) : null,
        renkler: [...new Set(u.varyantlar.map((v) => v.renk))],
        tukendi: u.varyantlar.every((v) => !stok.get(v.varyant_id)),
      })),
    });
    return;
  }

  const durumlar = DURUMLAR.filter((d) => f.durum.includes(d));
  const kosul: Prisma.IlanWhereInput = {
    ilan_durumu: 'YAYINDA',
    ...(durumlar.length ? { durum_derecesi: { in: durumlar } } : {}),
    fiyat: { gte: f.min, lte: f.max },
    birim: { varyant: { ...varyantKosulu, urun: urunKosulu } },
  };
  const [toplam, ilanlar] = await Promise.all([
    db.ilan.count({ where: kosul }),
    db.ilan.findMany({
      where: kosul,
      include: {
        gorseller: { orderBy: { sira: 'asc' }, take: 1 },
        birim: { include: { varyant: { include: { urun: { include: { kategori: true } } } } } },
      },
      orderBy: { olusturma_tarihi: 'desc' },
      skip: (f.sayfa - 1) * SAYFA_BOYU,
      take: SAYFA_BOYU,
    }),
  ]);
  res.json({
    toplam,
    sayfa_boyu: SAYFA_BOYU,
    kayitlar: ilanlar.map((i) => {
      const { varyant } = i.birim;
      return {
        tur: 'ikinci_el',
        id: i.ilan_id,
        ad: varyant.urun.ad,
        kategori: varyant.urun.kategori.ad,
        beden: varyant.beden,
        renkler: [varyant.renk],
        durum: DURUM_TANIMLARI[i.durum_derecesi].ad,
        fiyat: i.fiyat,
        eski_fiyat: varyant.urun.katalog_fiyati,
        gorsel: i.gorseller[0] ? gorselAdresi(i.gorseller[0].dosya_yolu) : null,
      };
    }),
  });
});

vitrinYollari.get('/urunler/:id', async (req, res) => {
  const u = await db.urun.findFirst({
    where: { urun_id: idOku(req), urun_durumu: 'SATISTA' },
    include: { gorseller: { orderBy: { sira: 'asc' } }, varyantlar: true, kategori: true },
  });
  if (!u) throw bulunamadi('Bu ürün satışta değil.');
  const stok = await satilabilirStok(u.varyantlar.map((v) => v.varyant_id));
  const guncel = guncelFiyat(u);
  const ikinciEl = await db.ilan.count({ where: { ilan_durumu: 'YAYINDA', birim: { varyant: { urun_id: u.urun_id } } } });
  res.json({
    urun_id: u.urun_id,
    ad: u.ad,
    aciklama: u.aciklama,
    kumas: u.kumas,
    kategori: u.kategori.ad,
    fiyat: guncel,
    eski_fiyat: guncel.lt(u.katalog_fiyati) ? u.katalog_fiyati : null,
    gorseller: u.gorseller.map((g) => gorselAdresi(g.dosya_yolu)),
    varyantlar: u.varyantlar.map((v) => ({ varyant_id: v.varyant_id, beden: v.beden, renk: v.renk, stok: stok.get(v.varyant_id) ?? 0 })),
    ikinci_el_ilan_sayisi: ikinciEl,
  });
});
