import type { Kullanici, Rol } from '@prisma/client';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { app } from '../src/app.js';
import { db } from '../src/db.js';
import { belirtecUret } from '../src/middleware/kimlik.js';
import { PARAMETRELER } from '../src/services/parametre.js';

export { app, db, request };

export const SIFRE = 'Parola123';
const HASH = bcrypt.hashSync(SIFRE, 4);

export async function temizle() {
  await db.$executeRawUnsafe(
    'TRUNCATE kullanici, kategori, urun, urun_varyant, urun_birimi, ilan, gorsel, siparis, siparis_kalemi, odeme, iade_talebi, sistem_parametresi RESTART IDENTITY CASCADE',
  );
  await db.sistemParametresi.createMany({
    data: Object.entries(PARAMETRELER).map(([kod, p]) => ({ kod, deger: p.deger, aciklama: p.aciklama })),
  });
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
