import type { Kullanici, Rol } from '@prisma/client';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { app } from '../src/app.js';
import { db } from '../src/db.js';
import { belirtecUret } from '../src/middleware/kimlik.js';
import { parcaUret } from '../src/modules/depo.js';
import { sonEpostalar } from '../src/services/eposta.js';
import { odemeServisi } from '../src/services/odeme.js';
import { PARAMETRELER } from '../src/services/parametre.js';

export { app, db, request };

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

export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

let takip = 0;
export const takipNo = () => `TKP-${String(++takip).padStart(6, '0')}`;

export const teslimBildir = (takip_no: string, ek: object = {}, anahtar = 'test-kargo-anahtari') =>
  request(app).post('/api/integrations/cargo/delivered').set('x-kargo-anahtari', anahtar).send({ takip_no, ...ek });
