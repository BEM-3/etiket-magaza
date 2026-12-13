import type { Kullanici, Rol } from '@prisma/client';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { app } from '../src/app.js';
import { db } from '../src/db.js';
import { belirtecUret } from '../src/middleware/kimlik.js';
import { parcaUret } from '../src/modules/depo.js';
import { sonEpostalar } from '../src/services/eposta.js';
import { sifrele } from '../src/services/guvenlik.js';
import { odemeServisi } from '../src/services/odeme.js';
import { PARAMETRELER } from '../src/services/parametre.js';
import { ekle, GUN } from '../src/services/zaman.js';

export { app, db, request };

export const GECERLI_IBAN = 'TR330006100519786457841326';
export const GECERLI_TC = '10000000146';
export const ADRES = 'Deneme Mah. Test Sok. No: 1, İzmit / Kocaeli';
export const SIFRE = 'Parola123';
const HASH = bcrypt.hashSync(SIFRE, 4);

export async function temizle() {
  await db.$executeRawUnsafe(
    'TRUNCATE kullanici, kategori, urun, urun_varyant, urun_birimi, ilan, gorsel, siparis, siparis_kalemi, odeme, iade_talebi, sistem_parametresi RESTART IDENTITY CASCADE',
  );
  await db.sistemParametresi.createMany({
    data: Object.entries(PARAMETRELER).map(([kod, p]) => ({ kod, deger: p.deger, aciklama: p.aciklama })),
  });
  odemeServisi.iadeler.length = 0;
  sonEpostalar.length = 0;
}

let no = 0;
export type Oyuncu = { k: Kullanici; id: number; t: string };

export async function oyuncu(rol: Rol = 'UYE', veri: Partial<Kullanici> = {}): Promise<Oyuncu> {
  no += 1;
  const k = await db.kullanici.create({
    data: { ad: 'Elif', soyad: 'Sarı', eposta: `kisi${no}@test.local`, telefon: '+905550000000', sifre_hash: HASH, rol, ...veri },
  });
  return { k, id: k.kullanici_id, t: (await belirtecUret(k.kullanici_id)).belirtec };
}

export const satici = (veri: Partial<Kullanici> = {}) =>
  oyuncu('UYE', { iban_sifreli: sifrele(GECERLI_IBAN), tc_sifreli: sifrele(GECERLI_TC), ...veri });

type Metot = 'get' | 'post' | 'put' | 'patch' | 'delete';
export const istek = (o: Oyuncu | null, metot: Metot, yol: string, govde?: object) => {
  let r = request(app)[metot](`/api${yol}`);
  if (o) r = r.set('Authorization', `Bearer ${o.t}`);
  return govde ? r.send(govde) : r;
};

export async function urun(secenek: { fiyat?: number; stok?: number; beden?: string; ad?: string } = {}) {
  const kategori = await db.kategori.create({ data: { ad: 'Trençkot' } });
  const u = await db.urun.create({
    data: {
      kategori_id: kategori.kategori_id, ad: secenek.ad ?? 'Klasik Trençkot', aciklama: 'Deneme ürünü açıklaması', kumas: 'Pamuk',
      katalog_fiyati: secenek.fiyat ?? 1000, urun_durumu: 'SATISTA',
      gorseller: { create: { dosya_yolu: 'genel/deneme.png' } },
      varyantlar: { create: { beden: secenek.beden ?? 'M', renk: 'Siyah' } },
    },
    include: { varyantlar: true },
  });
  const v = u.varyantlar[0];
  return { urun_id: u.urun_id, varyant_id: v.varyant_id, kodlar: secenek.stok ? await parcaUret(v.varyant_id, secenek.stok) : [] };
}

let kod = 0;
/** Üyenin mağazadan aldığı ve teslim edilmiş parça. */
export async function sahipliParca(sahipId: number, s: { odenen?: number; katalog?: number; teslimGun?: number; varyantId?: number } = {}) {
  const varyant_id = s.varyantId ?? (await urun({ fiyat: s.katalog ?? 3000 })).varyant_id;
  kod += 1;
  const etiket_kodu = `TEST${String(kod).padStart(8, '0')}`;
  const teslim = ekle(new Date(), -(s.teslimGun ?? 30) * GUN);
  const birim = await db.urunBirimi.create({ data: { varyant_id, etiket_kodu, sahip_id: sahipId, birim_durumu: 'MUSTERIDE' } });
  const siparis = await db.siparis.create({
    data: {
      alici_id: sahipId, siparis_tipi: 'MAGAZA', siparis_durumu: 'TESLIM_EDILDI', teslimat_adresi: ADRES,
      odeme_tarihi: teslim, kargo_tarihi: teslim, teslim_tarihi: teslim,
      kalemler: { create: { varyant_id, birim_id: birim.birim_id, birim_fiyat: s.odenen ?? 3500 } },
      odeme: { create: { tutar: s.odenen ?? 3500, kargo_ucreti: 0, odeme_servis_ref: `T-${etiket_kodu}` } },
    },
  });
  return { birim_id: birim.birim_id, varyant_id, etiket_kodu, siparis_id: siparis.siparis_id };
}

export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

/** API üzerinden kod doğrular ve ilan açar. */
export async function ilanAc(o: Oyuncu, etiket_kodu: string, fiyat: number, durum = 'COK_IYI', fotograf = 3) {
  const d = await istek(o, 'post', '/ilanlar/kod-dogrula', { etiket_kodu });
  if (d.status !== 200) return d;
  let r = request(app).post('/api/ilanlar').set('Authorization', `Bearer ${o.t}`)
    .field('dogrulama_belirteci', d.body.dogrulama_belirteci).field('durum_derecesi', durum)
    .field('fiyat', String(fiyat)).field('aciklama', 'Az giyildi, temiz.');
  for (let i = 0; i < fotograf; i++) r = r.attach('gorseller', PNG, `f${i}.png`);
  return r;
}

/** Satın al → öde; siparis_id döner. */
export async function satinAl(alici: Oyuncu, ilanId: number): Promise<number> {
  const r = await istek(alici, 'post', `/ilanlar/${ilanId}/satin-al`);
  const s = await istek(alici, 'post', '/odeme/sonuc', { belirtec: r.body.odeme_belirteci, basarili: true, adres: ADRES });
  if (s.status !== 201) throw new Error(JSON.stringify(s.body));
  return s.body.siparis_id;
}

let takip = 0;
export const takipNo = () => `TKP-${String(++takip).padStart(6, '0')}`;

export const teslimBildir = (takip_no: string, ek: object = {}, anahtar = 'test-kargo-anahtari') =>
  request(app).post('/api/integrations/cargo/delivered').set('x-kargo-anahtari', anahtar).send({ takip_no, ...ek });

/** Teslim edilmiş, kod bekleyen ikinci el siparişi. */
export async function teslimEdilmisIkinciEl(fiyat = 1800) {
  const s = await satici();
  const alici = await oyuncu('UYE', { ad: 'Mert', soyad: 'Aydın' });
  const parca = await sahipliParca(s.id, { odenen: 3500, katalog: 3000 });
  const ilan = await ilanAc(s, parca.etiket_kodu, fiyat);
  const siparisId = await satinAl(alici, ilan.body.ilan_id);
  const no1 = takipNo();
  await istek(s, 'post', `/satici/siparisler/${siparisId}/kargo`, { takip_no: no1 }).expect(200);
  await teslimBildir(no1).expect(200);
  return { satici: s, alici, parca, ilanId: ilan.body.ilan_id as number, siparisId };
}
