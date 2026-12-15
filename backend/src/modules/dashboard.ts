// PROJ-30 — FR-42, SRS 4.7
import { Prisma, type Kullanici } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { dogrula } from '../middleware/dogrula.js';
import { requireRole } from '../middleware/kimlik.js';
import { bulunamadi, gecersiz } from '../services/hata.js';
import { satilabilirStok } from '../services/islemler.js';
import { parametre } from '../services/parametre.js';
import { ayAnahtari, gunAnahtari, gunBasi, gunSonu } from '../services/zaman.js';

type Gosterge = { ad: string; deger: number; birim: 'adet' | 'tl' | 'yuzde' };
type Tablo = { ad: string; basliklar: string[]; satirlar: (string | number)[][] };
type Pano = { gostergeler: Gosterge[]; tablolar: Record<string, Tablo>; aylik?: { ay: string; magaza: number; ikinci_el: number }[] };
type Aralik = { gte: Date; lte: Date };

const adet = (ad: string, deger: number): Gosterge => ({ ad, deger, birim: 'adet' });
const tl = (ad: string, deger: Prisma.Decimal | number | null): Gosterge => ({ ad, deger: Number(deger ?? 0), birim: 'tl' });

const tarih = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tarihi YYYY-AA-GG biçiminde girin.')
  .refine((t) => !Number.isNaN(Date.parse(t)), 'Geçerli bir tarih girin.');

function aralikOku(sorgu: unknown): Aralik {
  const v = dogrula(z.object({ baslangic: tarih.optional(), bitis: tarih.optional() }), sorgu);
  const bitis = v.bitis ?? gunAnahtari(new Date());
  const baslangic = v.baslangic ?? `${Number(bitis.slice(0, 4)) - 1}${bitis.slice(4).replace('02-29', '02-28')}`;
  if (baslangic > bitis) throw gecersiz('Başlangıç tarihi bitiş tarihinden sonra olamaz.');
  return { gte: gunBasi(baslangic), lte: gunSonu(bitis) };
}

// --- Admin ---

async function adminPanosu(a: Aralik): Promise<Pano> {
  // VARSAYIM: ciro = ürün tutarı (kargo hariç), iade edilen ödemeler düşülür (acik-sorular.md S-13).
  const odemeler = await db.odeme.findMany({
    where: { odeme_tarihi: a },
    select: { tutar: true, komisyon_tutari: true, odeme_durumu: true, odeme_tarihi: true, siparis: { select: { siparis_tipi: true, siparis_durumu: true } } },
  });
  const gecerli = odemeler.filter((o) => o.odeme_durumu !== 'IADE_EDILDI');
  const toplam = (liste: typeof odemeler) => liste.reduce((t, o) => t.add(o.tutar), new Prisma.Decimal(0)).toNumber();
  const komisyon = gecerli
    .filter((o) => o.odeme_durumu === 'SERBEST' || o.odeme_durumu === 'HAKEDIS_ODENDI')
    .reduce((t, o) => t.add(o.komisyon_tutari ?? 0), new Prisma.Decimal(0)).toNumber();
  const iadeEdilen = odemeler.filter((o) => o.siparis.siparis_durumu === 'IADE_EDILDI').length;
  const [aktifIlan, acikUyusmazlik, kararlar] = await Promise.all([
    db.ilan.count({ where: { ilan_durumu: { in: ['YAYINDA', 'REZERVE'] } } }),
    db.iadeTalebi.count({ where: { iade_tipi: 'KOD_UYUSMAZLIGI', iade_durumu: 'ADMIN_INCELEMESINDE' } }),
    db.iadeTalebi.findMany({
      where: { iade_tipi: 'KOD_UYUSMAZLIGI', karar_tarihi: a, iade_durumu: { not: 'ADMIN_INCELEMESINDE' } },
      include: { karar_veren: true },
      orderBy: { karar_tarihi: 'desc' },
    }),
  ]);

  const aylar = new Map<string, { ay: string; magaza: number; ikinci_el: number }>();
  const ilk = new Date(`${ayAnahtari(a.gte)}-01T00:00:00Z`);
  const son = ayAnahtari(a.lte);
  for (const d = ilk; d.toISOString().slice(0, 7) <= son && aylar.size < 60; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const ay = d.toISOString().slice(0, 7);
    aylar.set(ay, { ay, magaza: 0, ikinci_el: 0 });
  }
  for (const o of gecerli) {
    const ay = aylar.get(ayAnahtari(o.odeme_tarihi));
    if (ay) ay[o.siparis.siparis_tipi === 'MAGAZA' ? 'magaza' : 'ikinci_el'] += o.tutar.toNumber();
  }
  const aylik = [...aylar.values()];

  return {
    gostergeler: [
      tl('Mağaza cirosu', toplam(gecerli.filter((o) => o.siparis.siparis_tipi === 'MAGAZA'))),
      tl('İkinci el cirosu', toplam(gecerli.filter((o) => o.siparis.siparis_tipi === 'IKINCI_EL'))),
      tl('Komisyon geliri', komisyon),
      adet('Aktif ilan', aktifIlan),
      adet('Açık kod uyuşmazlığı', acikUyusmazlik),
      { ad: 'İade oranı', deger: odemeler.length ? Math.round((iadeEdilen / odemeler.length) * 1000) / 10 : 0, birim: 'yuzde' },
    ],
    aylik,
    tablolar: {
      aylik_ciro: {
        ad: 'Aylık ciro',
        basliklar: ['Ay', 'Mağaza (TL)', 'İkinci el (TL)', 'Toplam (TL)'],
        satirlar: aylik.map((x) => [x.ay, x.magaza, x.ikinci_el, x.magaza + x.ikinci_el]),
      },
      son_kararlar: {
        ad: 'Son uyuşmazlık kararları',
        basliklar: ['Kayıt', 'Sipariş', 'Karar', 'Karar veren', 'Tarih'],
        satirlar: kararlar.map((k) => [
          `#${k.iade_id}`, `#${k.siparis_id}`,
          k.iade_durumu === 'REDDEDILDI' ? 'Satıcı haklı' : 'Alıcı haklı',
          k.karar_veren ? `${k.karar_veren.ad} ${k.karar_veren.soyad}` : '',
          gunAnahtari(k.karar_tarihi!),
        ]),
      },
    },
  };
}

// --- Katalog Yöneticisi ---

async function katalogPanosu(a: Aralik): Promise<Pano> {
  const [durumlar, varyantlar, esik] = await Promise.all([
    db.urun.groupBy({ by: ['urun_durumu'], where: { olusturma_tarihi: a }, _count: true }),
    db.urunVaryant.findMany({ where: { urun: { urun_durumu: 'SATISTA', olusturma_tarihi: a } }, include: { urun: true } }),
    parametre('DUSUK_STOK_ESIGI'),
  ]);
  const stok = await satilabilirStok(varyantlar.map((v) => v.varyant_id));
  const azalan = varyantlar.filter((v) => stok.get(v.varyant_id)! < esik);
  const say = (d: string) => durumlar.find((x) => x.urun_durumu === d)?._count ?? 0;
  return {
    gostergeler: [
      adet('Satışta', say('SATISTA')),
      adet('Taslak', say('TASLAK')),
      adet('Kaldırılan', say('KALDIRILDI')),
      adet(`Stoku ${esik}’in altındaki varyant`, azalan.length),
    ],
    tablolar: {
      azalan_stok: {
        ad: 'Stoku azalan varyantlar',
        basliklar: ['Ürün', 'Beden', 'Renk', 'Satılabilir stok'],
        satirlar: azalan.map((v) => [v.urun.ad, v.beden, v.renk, stok.get(v.varyant_id)!]),
      },
    },
  };
}

// --- Depo Görevlisi ---

async function depoPanosu(a: Aralik): Promise<Pano> {
  const [bekleyen, depoda, musteride, varyantlar, iadeler, girisler] = await Promise.all([
    db.siparis.findMany({
      where: { siparis_tipi: 'MAGAZA', siparis_durumu: 'ODENDI', odeme_tarihi: a },
      include: { _count: { select: { kalemler: true } } },
      orderBy: { odeme_tarihi: 'asc' },
    }),
    db.urunBirimi.count({ where: { birim_durumu: 'DEPODA' } }),
    db.urunBirimi.count({ where: { birim_durumu: { in: ['MUSTERIDE', 'ILANDA'] } } }),
    db.urunVaryant.findMany({ where: { urun: { urun_durumu: 'SATISTA' } }, include: { urun: true } }),
    db.iadeTalebi.count({ where: { iade_tipi: 'CAYMA', iade_durumu: { in: ['ACIK', 'URUN_YOLDA'] }, acilis_tarihi: a } }),
    db.urunBirimi.count({ where: { olusturma_tarihi: a } }),
  ]);
  const stok = await satilabilirStok(varyantlar.map((v) => v.varyant_id));
  const biten = varyantlar.filter((v) => stok.get(v.varyant_id) === 0);
  return {
    gostergeler: [
      adet('Hazırlanacak sipariş', bekleyen.length),
      adet('Depodaki parça', depoda),
      adet('Müşterilerdeki parça', musteride),
      adet('Stoku kalmayan varyant', biten.length),
      adet('Bekleyen mağaza iadesi', iadeler),
      adet('Dönemde girilen parça', girisler),
    ],
    tablolar: {
      bekleyen_siparisler: {
        ad: 'Hazırlanacak siparişler',
        basliklar: ['Sipariş', 'Ödeme tarihi', 'Ürün adedi'],
        satirlar: bekleyen.map((s) => [`#${s.siparis_id}`, gunAnahtari(s.odeme_tarihi!), s._count.kalemler]),
      },
      stoku_biten: {
        ad: 'Stoku kalmayan varyantlar',
        basliklar: ['Ürün', 'Beden', 'Renk'],
        satirlar: biten.map((v) => [v.urun.ad, v.beden, v.renk]),
      },
    },
  };
}

// --- Üye (satıcı) ---

async function uyePanosu(a: Aralik, uyeId: number): Promise<Pano> {
  const [aktif, satislar] = await Promise.all([
    db.ilan.count({ where: { satici_id: uyeId, ilan_durumu: { in: ['YAYINDA', 'REZERVE'] } } }),
    db.siparis.findMany({
      where: { satici_id: uyeId, odeme_tarihi: a },
      include: { odeme: true, kalemler: { include: { varyant: { include: { urun: { select: { ad: true } } } } } } },
      orderBy: { odeme_tarihi: 'desc' },
    }),
  ]);
  const net = (durum: string) =>
    satislar.filter((s) => s.odeme?.odeme_durumu === durum).reduce((t, s) => t.add(s.odeme!.satici_net ?? 0), new Prisma.Decimal(0));
  return {
    gostergeler: [
      adet('Aktif ilan', aktif),
      adet('Tamamlanan satış', satislar.filter((s) => s.siparis_durumu === 'TAMAMLANDI').length),
      tl('Bekleyen hakediş', net('SERBEST')),
      tl('Ödenen hakediş', net('HAKEDIS_ODENDI')),
    ],
    tablolar: {
      satislar: {
        ad: 'Satışlarım',
        basliklar: ['Sipariş', 'Ürün', 'Satış tarihi', 'Fiyat (TL)', 'Komisyon (TL)', 'Net (TL)', 'Durum'],
        satirlar: satislar.map((s) => [
          `#${s.siparis_id}`, s.kalemler[0].varyant.urun.ad, gunAnahtari(s.odeme_tarihi!),
          s.odeme!.tutar.toNumber(), s.odeme!.komisyon_tutari?.toNumber() ?? 0, s.odeme!.satici_net?.toNumber() ?? 0,
          SIPARIS_DURUM_ADI[s.siparis_durumu],
        ]),
      },
    },
  };
}

const SIPARIS_DURUM_ADI: Record<string, string> = {
  ODENDI: 'Kargo bekliyor', KARGODA: 'Kargoda', TESLIM_EDILDI: 'Teslim edildi', TAMAMLANDI: 'Tamamlandı',
  IADE_SURECINDE: 'İade sürecinde', IADE_EDILDI: 'İade edildi', IPTAL: 'İptal',
};

function pano(k: Kullanici, a: Aralik): Promise<Pano> {
  switch (k.rol) {
    case 'ADMIN': return adminPanosu(a);
    case 'KATALOG': return katalogPanosu(a);
    case 'DEPO': return depoPanosu(a);
    case 'UYE': return uyePanosu(a, k.kullanici_id);
  }
}

export const dashboardYollari = Router();
dashboardYollari.use(requireRole());

dashboardYollari.get('/', async (req, res) => {
  res.json(await pano(req.kullanici!, aralikOku(req.query)));
});

const BOM = String.fromCharCode(0xfeff);

/** Excel'in Türkçe ayarında doğru açılan CSV: noktalı virgül, ondalık virgül, UTF-8 BOM. */
export function csv(t: Tablo): string {
  const hucre = (h: string | number) => {
    if (typeof h === 'number') return String(h).replace('.', ',');
    // "=", "+", "-", "@" ile başlayan metinler tabloda formül olarak çalışmasın.
    const guvenli = /^[=+\-@\t\r]/.test(h) ? `'${h}` : h;
    return /[";\n\r]/.test(guvenli) ? `"${guvenli.replaceAll('"', '""')}"` : guvenli;
  };
  return `${BOM}${[t.basliklar, ...t.satirlar].map((s) => s.map(hucre).join(';')).join('\r\n')}\r\n`;
}

dashboardYollari.get('/csv/:tablo', async (req, res) => {
  const { tablolar } = await pano(req.kullanici!, aralikOku(req.query));
  const ad = String(req.params.tablo);
  if (!Object.hasOwn(tablolar, ad)) throw bulunamadi('Böyle bir tablo yok.');
  res.type('text/csv').set('Content-Disposition', `attachment; filename="${ad}.csv"`).send(csv(tablolar[ad]));
});
