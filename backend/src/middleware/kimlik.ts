import type { Kullanici, Rol } from '@prisma/client';
import type { Request, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../db.js';
import { ortam } from '../ortam.js';
import { oturumYok, yetkisiz } from '../services/hata.js';
import { parametre } from '../services/parametre.js';

declare module 'express-serve-static-core' {
  interface Request {
    kullanici?: Kullanici;
  }
}

/** 30 dakikalık erişim belirteci (NFR-07). */
export async function belirtecUret(kullaniciId: number): Promise<{ belirtec: string; bitis: Date }> {
  const dakika = await parametre('OTURUM_DAKIKA');
  const saniye = Math.round(dakika * 60);
  return {
    belirtec: jwt.sign({}, ortam.JWT_GIZLI, { subject: String(kullaniciId), audience: 'oturum', expiresIn: saniye }),
    bitis: new Date(Date.now() + saniye * 1000),
  };
}

/**
 * FR-06 askı nedeni. SRS veri modelinde neden alanı yoktur.
 * VARSAYIM: neden uyarı sayısından türetilir; yönetici gerekçesi e-postayla iletilir (acik-sorular.md S-02).
 */
export async function askiNedeni(k: Kullanici): Promise<string> {
  const esik = await parametre('UYARI_ASKI_ESIGI');
  return k.uyari_sayisi >= esik
    ? `Hesabınız ${k.uyari_sayisi} uyarıya ulaştığı için askıya alındı. Askıyı yalnızca yönetici kaldırabilir.`
    : 'Hesabınız yönetici kararıyla askıya alındı. Gerekçe e-posta adresinize gönderildi.';
}

async function oku(req: Request): Promise<Kullanici | null> {
  const baslik = req.headers.authorization;
  if (!baslik?.startsWith('Bearer ')) return null;
  let id: number;
  try {
    id = Number(jwt.verify(baslik.slice(7), ortam.JWT_GIZLI, { audience: 'oturum' }).sub);
  } catch {
    throw oturumYok('Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.');
  }
  // Rol ve hesap durumu her istekte veritabanından okunur; askı veya rol değişikliği hemen etkili olur.
  const k = await db.kullanici.findUnique({ where: { kullanici_id: id } });
  if (!k || k.hesap_durumu === 'SILINDI') throw oturumYok('Bu hesap artık kullanılamıyor.');
  if (k.hesap_durumu === 'ASKIDA') throw yetkisiz(await askiNedeni(k), 'ASKIDA');
  return k;
}

/** Giriş zorunlu değildir; belirteç varsa kullanıcı tanınır. */
export const kimlikVarsa: RequestHandler = async (req, _res, next) => {
  try {
    req.kullanici = (await oku(req)) ?? undefined;
  } catch {
    // Herkese açık sayfalar, süresi dolmuş belirteçle de görüntülenebilir.
  }
  next();
};

/** Giriş zorunlu; rol verilmişse yalnızca o roller (FR-05). */
export const requireRole = (...roller: Rol[]): RequestHandler => async (req, _res, next) => {
  const k = await oku(req);
  if (!k) throw oturumYok('Bu işlem için giriş yapmalısınız.');
  if (roller.length > 0 && !roller.includes(k.rol)) throw yetkisiz('Bu işlem için yetkiniz yok.');
  req.kullanici = k;
  next();
};

/** Yetki matrisindeki "kendi" kontrolü (SRS 3.2). */
export function kendiKaydi(req: Request, sahipId: number | null, mesaj = 'Bu kayıt size ait değil.') {
  if (req.kullanici!.kullanici_id !== sahipId) throw yetkisiz(mesaj);
}
