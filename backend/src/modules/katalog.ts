// PROJ-10 — FR-07–FR-11, NFR-21
import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { dogrula, idOku, metin, para } from '../middleware/dogrula.js';
import { requireRole } from '../middleware/kimlik.js';
import { guncelFiyat } from '../services/fiyat.js';
import { gorselAdresi, gorselAl, gorselleriDenetle, gorselleriKaydet, gorselleriSil } from '../services/gorsel.js';
import { bulunamadi, cakisma, gecersiz } from '../services/hata.js';
import { islemBaslat, satilabilirStok } from '../services/islemler.js';

export const katalogYollari = Router();
katalogYollari.use(requireRole('KATALOG'));

const EN_FAZLA_SEVIYE = 3;
const EN_FAZLA_GORSEL = 8;

// --- Kategoriler (FR-09) ---

async function seviye(kategoriId: number): Promise<number> {
  let n = 0;
  let id: number | null = kategoriId;
  while (id !== null) {
    const k: { ust_kategori_id: number | null } | null = await db.kategori.findUnique({
      where: { kategori_id: id },
      select: { ust_kategori_id: true },
    });
    if (!k) throw bulunamadi('Üst kategori bulunamadı.');
    n += 1;
    id = k.ust_kategori_id;
  }
  return n;
}

katalogYollari.post('/kategoriler', async (req, res) => {
  const v = dogrula(
    z.object({ ad: metin('Kategori adı', 2, 60), ust_kategori_id: z.number().int().positive().nullish() }),
    req.body,
  );
  const ust = v.ust_kategori_id ?? null;
  if (ust !== null && (await seviye(ust)) >= EN_FAZLA_SEVIYE) {
    throw gecersiz(`Kategori ağacı en fazla ${EN_FAZLA_SEVIYE} seviye olabilir.`);
  }
  const ayni = await db.kategori.findFirst({ where: { ust_kategori_id: ust, ad: { equals: v.ad, mode: 'insensitive' } } });
  if (ayni) throw cakisma('Aynı seviyede bu adda bir kategori zaten var.');
  res.status(201).json(await db.kategori.create({ data: { ad: v.ad, ust_kategori_id: ust } }));
});

katalogYollari.patch('/kategoriler/:id', async (req, res) => {
  const { ad } = dogrula(z.object({ ad: metin('Kategori adı', 2, 60) }), req.body);
  const id = idOku(req);
  if (!(await db.kategori.findUnique({ where: { kategori_id: id } }))) throw bulunamadi('Kategori bulunamadı.');
  res.json(await db.kategori.update({ where: { kategori_id: id }, data: { ad } }));
});

katalogYollari.delete('/kategoriler/:id', async (req, res) => {
  const id = idOku(req);
  const k = await db.kategori.findUnique({
    where: { kategori_id: id },
    include: { _count: { select: { alt_kategoriler: true, urunler: true } } },
  });
  if (!k) throw bulunamadi('Kategori bulunamadı.');
  if (k._count.alt_kategoriler || k._count.urunler) throw cakisma('Alt kategorisi veya ürünü olan kategori silinemez.');
  await db.kategori.delete({ where: { kategori_id: id } });
  res.status(204).end();
});

// --- Ürünler (FR-07) ---

const urunAlanlari = {
  ad: metin('Ürün adı', 3, 120),
  aciklama: metin('Açıklama', 10, 4000),
  kumas: metin('Kumaş bilgisi', 2, 200),
  katalog_fiyati: para('Katalog fiyatı'),
  kategori_id: z.coerce.number('Kategori seçin.').int('Kategori seçin.').positive('Kategori seçin.'),
};

const urunDahil = {
  kategori: true,
  varyantlar: { orderBy: [{ renk: 'asc' }, { beden: 'asc' }] },
  gorseller: { orderBy: { sira: 'asc' } },
} satisfies Prisma.UrunInclude;

type TamUrun = Prisma.UrunGetPayload<{ include: typeof urunDahil }>;

async function urunCikti(urunler: TamUrun[]) {
  const stok = await satilabilirStok(urunler.flatMap((u) => u.varyantlar.map((v) => v.varyant_id)));
  return urunler.map((u) => ({
    ...u,
    guncel_fiyat: guncelFiyat(u),
    gorseller: u.gorseller.map((g) => ({ gorsel_id: g.gorsel_id, adres: gorselAdresi(g.dosya_yolu) })),
    varyantlar: u.varyantlar.map((v) => ({ ...v, stok: stok.get(v.varyant_id) ?? 0 })),
    stok: u.varyantlar.reduce((t, v) => t + (stok.get(v.varyant_id) ?? 0), 0),
  }));
}

async function urunBul(id: number) {
  const u = await db.urun.findUnique({ where: { urun_id: id }, include: urunDahil });
  if (!u) throw bulunamadi('Ürün bulunamadı.');
  return u;
}

async function kategoriVar(id: number) {
  if (!(await db.kategori.findUnique({ where: { kategori_id: id } }))) throw gecersiz('Seçilen kategori bulunamadı.');
}

const cikti = async (id: number) => (await urunCikti([await urunBul(id)]))[0];

katalogYollari.get('/urunler', async (_req, res) => {
  res.json(await urunCikti(await db.urun.findMany({ include: urunDahil, orderBy: { urun_id: 'desc' } })));
});

katalogYollari.post('/urunler', gorselAl(EN_FAZLA_GORSEL), async (req, res) => {
  const v = dogrula(z.object(urunAlanlari), req.body);
  await kategoriVar(v.kategori_id);
  const dosyalar = gorselleriDenetle(req.files as Express.Multer.File[], 1, EN_FAZLA_GORSEL);
  const yollar = await gorselleriKaydet(dosyalar);
  try {
    const u = await db.urun.create({
      data: { ...v, gorseller: { create: yollar.map((dosya_yolu, sira) => ({ dosya_yolu, sira })) } },
    });
    res.status(201).json(await cikti(u.urun_id));
  } catch (e) {
    await gorselleriSil(yollar);
    throw e;
  }
});

katalogYollari.patch('/urunler/:id', async (req, res) => {
  const id = idOku(req);
  const v = dogrula(z.object(urunAlanlari).partial(), req.body);
  const u = await urunBul(id);
  if (v.kategori_id) await kategoriVar(v.kategori_id);
  if (v.katalog_fiyati && u.indirimli_fiyat && u.indirimli_fiyat.gte(v.katalog_fiyati)) {
    throw gecersiz('Katalog fiyatı tanımlı indirimli fiyattan yüksek olmalıdır. Önce indirimi güncelleyin.');
  }
  await db.urun.update({ where: { urun_id: id }, data: v });
  res.json(await cikti(id));
});

// FR-10
katalogYollari.patch('/urunler/:id/durum', async (req, res) => {
  const id = idOku(req);
  const { urun_durumu } = dogrula(
    z.object({ urun_durumu: z.enum(['TASLAK', 'SATISTA', 'KALDIRILDI'], 'Geçerli bir durum seçin.') }),
    req.body,
  );
  const u = await urunBul(id);
  if (urun_durumu === 'SATISTA' && u.varyantlar.length === 0) {
    throw gecersiz('Ürünü satışa açmadan önce en az bir beden ve renk ekleyin.');
  }
  await db.urun.update({ where: { urun_id: id }, data: { urun_durumu } });
  res.json(await cikti(id));
});

// FR-11
katalogYollari.put('/urunler/:id/indirim', async (req, res) => {
  const id = idOku(req);
  const v = dogrula(
    z.object({
      indirimli_fiyat: para('İndirimli fiyat'),
      indirim_baslangic: z.coerce.date('İndirim başlangıç tarihini girin.'),
      indirim_bitis: z.coerce.date('İndirim bitiş tarihini girin.'),
    }),
    req.body,
  );
  const u = await urunBul(id);
  if (u.katalog_fiyati.lte(v.indirimli_fiyat)) throw gecersiz('İndirimli fiyat katalog fiyatından düşük olmalıdır.');
  if (v.indirim_bitis <= v.indirim_baslangic) throw gecersiz('İndirimin bitişi başlangıcından sonra olmalıdır.');
  await db.urun.update({ where: { urun_id: id }, data: v });
  res.json(await cikti(id));
});

katalogYollari.delete('/urunler/:id/indirim', async (req, res) => {
  const id = idOku(req);
  await urunBul(id);
  await db.urun.update({ where: { urun_id: id }, data: { indirimli_fiyat: null, indirim_baslangic: null, indirim_bitis: null } });
  res.json(await cikti(id));
});

// --- Görseller ---

katalogYollari.post('/urunler/:id/gorseller', gorselAl(EN_FAZLA_GORSEL), async (req, res) => {
  const id = idOku(req);
  await urunBul(id);
  const dosyalar = gorselleriDenetle(req.files as Express.Multer.File[], 1, EN_FAZLA_GORSEL);
  const yollar = await gorselleriKaydet(dosyalar);
  try {
    await islemBaslat(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM urun WHERE urun_id = ${id} FOR UPDATE`;
      const { _count, _max } = await tx.gorsel.aggregate({ where: { urun_id: id }, _count: true, _max: { sira: true } });
      if (_count + yollar.length > EN_FAZLA_GORSEL) throw gecersiz(`Bir ürünün en fazla ${EN_FAZLA_GORSEL} görseli olabilir.`);
      await tx.gorsel.createMany({ data: yollar.map((dosya_yolu, i) => ({ dosya_yolu, sira: (_max.sira ?? -1) + 1 + i, urun_id: id })) });
    });
  } catch (e) {
    await gorselleriSil(yollar);
    throw e;
  }
  res.status(201).json(await cikti(id));
});

katalogYollari.delete('/urunler/:id/gorseller/:gorselId', async (req, res) => {
  const id = idOku(req);
  const gorselId = idOku(req, 'gorselId');
  const silinen = await islemBaslat(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM urun WHERE urun_id = ${id} FOR UPDATE`;
    const g = await tx.gorsel.findFirst({ where: { gorsel_id: gorselId, urun_id: id } });
    if (!g) throw bulunamadi('Görsel bulunamadı.');
    if ((await tx.gorsel.count({ where: { urun_id: id } })) <= 1) throw gecersiz('Ürünün en az bir görseli olmalıdır.');
    await tx.gorsel.delete({ where: { gorsel_id: gorselId } });
    return g.dosya_yolu;
  });
  await gorselleriSil([silinen]);
  res.json(await cikti(id));
});

// --- Varyantlar (FR-08) ---

katalogYollari.post('/urunler/:id/varyantlar', async (req, res) => {
  const id = idOku(req);
  const v = dogrula(z.object({ beden: metin('Beden', 1, 20), renk: metin('Renk', 2, 30) }), req.body);
  const u = await urunBul(id);
  const esit = (a: string, b: string) => a.toLocaleLowerCase('tr-TR') === b.toLocaleLowerCase('tr-TR');
  if (u.varyantlar.some((x) => esit(x.beden, v.beden) && esit(x.renk, v.renk))) {
    throw cakisma(`Bu üründe ${v.beden} / ${v.renk} zaten var.`);
  }
  await db.urunVaryant.create({ data: { ...v, urun_id: id } });
  res.status(201).json(await cikti(id));
});

katalogYollari.delete('/varyantlar/:id', async (req, res) => {
  const id = idOku(req);
  const v = await db.urunVaryant.findUnique({
    where: { varyant_id: id },
    include: { _count: { select: { birimler: true, kalemler: true } } },
  });
  if (!v) throw bulunamadi('Varyant bulunamadı.');
  if (v._count.birimler || v._count.kalemler) throw cakisma('Parça kaydı veya siparişi olan varyant silinemez.');
  await db.urunVaryant.delete({ where: { varyant_id: id } });
  res.json(await cikti(v.urun_id));
});
