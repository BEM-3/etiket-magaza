// PROJ-06, PROJ-07, PROJ-08 — FR-01, FR-03, FR-05, FR-06, NFR-04–07, NFR-13
import type { Kullanici } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { askiNedeni, belirtecUret, requireRole } from '../middleware/kimlik.js';
import { dogrula, metin } from '../middleware/dogrula.js';
import { ApiHatasi, cakisma, oturumYok, yetkisiz } from '../services/hata.js';
import { islemBaslat, kilitle } from '../services/islemler.js';
import { parametre } from '../services/parametre.js';
import { DAKIKA, ekle } from '../services/zaman.js';

export const BCRYPT_COST = 10;

export const epostaSemasi = z.string('E-posta zorunludur.').trim().toLowerCase()
  .max(160, 'E-posta en fazla 160 karakter olabilir.')
  .pipe(z.email('Geçerli bir e-posta adresi girin.'));

export const sifreSemasi = z.string('Şifre zorunludur.')
  .min(8, 'Şifre en az 8 karakter olmalıdır.')
  // bcrypt yalnızca ilk 72 baytı kullanır; daha uzunu sessizce kesilmesin.
  .refine((s) => Buffer.byteLength(s) <= 72, 'Şifre en fazla 72 bayt olabilir.')
  .regex(/\p{L}/u, 'Şifre en az bir harf içermelidir.')
  .regex(/\d/, 'Şifre en az bir rakam içermelidir.');

export const telefonSemasi = z.string('Telefon zorunludur.')
  .transform((t) => t.replace(/[\s()-]/g, '').replace(/^(\+90|90|0)/, ''))
  .refine((t) => /^5\d{9}$/.test(t), 'Telefonu 05xx xxx xx xx biçiminde girin.')
  .transform((t) => `+90${t}`);

export const kisiSemasi = {
  ad: metin('Ad', 2, 60),
  soyad: metin('Soyad', 2, 60),
  eposta: epostaSemasi,
  telefon: telefonSemasi,
  sifre: sifreSemasi,
};

const kayitSemasi = z.object({
  ...kisiSemasi,
  kvkk_onay: z.literal(true, 'Üye olmak için KVKK aydınlatma metnini onaylamalısınız.'),
});

const girisSemasi = z.object({
  eposta: epostaSemasi,
  sifre: z.string('Şifre zorunludur.').min(1, 'Şifre zorunludur.').max(200, 'Şifre çok uzun.'),
});

export const kullaniciOzeti = (k: Kullanici) => ({
  kullanici_id: k.kullanici_id,
  ad: k.ad,
  soyad: k.soyad,
  eposta: k.eposta,
  rol: k.rol,
});

export async function epostaBosMu(eposta: string) {
  if (await db.kullanici.findUnique({ where: { eposta }, select: { kullanici_id: true } })) {
    throw cakisma('Bu e-posta adresiyle kayıtlı bir hesap zaten var.', 'EPOSTA_KAYITLI');
  }
}

// Kayıtlı olmayan e-postada da aynı sürede yanıt verilir.
const BOS_HASH = bcrypt.hashSync('kullanilmayan-sifre', BCRYPT_COST);

export const kimlikYollari = Router();

kimlikYollari.post('/kayit', async (req, res) => {
  const { kvkk_onay: _onay, sifre, ...v } = dogrula(kayitSemasi, req.body);
  await epostaBosMu(v.eposta);
  const k = await db.kullanici.create({
    // Kayıt ekranından yalnızca Üye rolü açılır (FR-44).
    data: { ...v, rol: 'UYE', sifre_hash: await bcrypt.hash(sifre, BCRYPT_COST), kvkk_onay_tarihi: new Date() },
  });
  res.status(201).json({ kullanici: kullaniciOzeti(k), ...(await belirtecUret(k.kullanici_id)) });
});

const kilitMesaji = (bitis: Date) => {
  const dk = Math.max(1, Math.ceil((bitis.getTime() - Date.now()) / DAKIKA));
  return new ApiHatasi(423, `Art arda hatalı giriş nedeniyle hesap kilitlendi. ${dk} dakika sonra tekrar deneyin.`, 'KILITLI');
};

kimlikYollari.post('/giris', async (req, res) => {
  const { eposta, sifre } = dogrula(girisSemasi, req.body);
  const aday = await db.kullanici.findUnique({ where: { eposta } });
  if (!aday || aday.hesap_durumu === 'SILINDI') {
    await bcrypt.compare(sifre, BOS_HASH);
    throw oturumYok('E-posta veya şifre hatalı.');
  }
  if (aday.giris_kilit_bitis && aday.giris_kilit_bitis > new Date()) throw kilitMesaji(aday.giris_kilit_bitis);

  const dogru = await bcrypt.compare(sifre, aday.sifre_hash);
  const limit = await parametre('SIFRE_HATA_LIMITI');
  const kilitDk = await parametre('GIRIS_KILIT_DAKIKA');

  // Kilit, eşzamanlı denemelerle aşılamasın diye satır kilidi altında yeniden kontrol edilir.
  const sonuc = await islemBaslat(async (tx) => {
    await kilitle(tx, 'kullanici', aday.kullanici_id);
    const k = await tx.kullanici.findUniqueOrThrow({ where: { kullanici_id: aday.kullanici_id } });
    if (k.giris_kilit_bitis && k.giris_kilit_bitis > new Date()) return { kilit: k.giris_kilit_bitis };
    if (dogru) {
      return { k: await tx.kullanici.update({ where: { kullanici_id: k.kullanici_id }, data: { giris_hata_sayisi: 0, giris_kilit_bitis: null } }) };
    }
    const hata = k.giris_hata_sayisi + 1;
    const kilit = hata >= limit ? ekle(new Date(), kilitDk * DAKIKA) : null;
    await tx.kullanici.update({
      where: { kullanici_id: k.kullanici_id },
      data: { giris_hata_sayisi: kilit ? 0 : hata, giris_kilit_bitis: kilit },
    });
    return kilit ? { kilit } : {};
  });

  if (sonuc.kilit) throw kilitMesaji(sonuc.kilit);
  if (!sonuc.k) throw oturumYok('E-posta veya şifre hatalı.');
  if (sonuc.k.hesap_durumu === 'ASKIDA') throw yetkisiz(await askiNedeni(sonuc.k), 'ASKIDA');
  res.json({ kullanici: kullaniciOzeti(sonuc.k), ...(await belirtecUret(sonuc.k.kullanici_id)) });
});

kimlikYollari.get('/ben', requireRole(), (req, res) => {
  res.json({ kullanici: kullaniciOzeti(req.kullanici!) });
});
