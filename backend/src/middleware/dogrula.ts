import type { ErrorRequestHandler, Request } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { ApiHatasi, bulunamadi } from '../services/hata.js';

z.config(z.locales.tr());

/** İstek gövdesini/sorgusunu doğrular; ilk hatayı Türkçe mesajla döner. */
export function dogrula<S extends z.ZodType>(sema: S, veri: unknown): z.output<S> {
  const s = sema.safeParse(veri ?? {});
  if (s.success) return s.data;
  const ilk = s.error.issues[0];
  throw new ApiHatasi(400, ilk.message, 'DOGRULAMA', { alan: ilk.path.join('.') });
}

export function idOku(req: Request, ad = 'id'): number {
  const n = Number(req.params[ad]);
  if (!Number.isInteger(n) || n < 1 || n > 2_147_483_647) throw bulunamadi('Kayıt bulunamadı.');
  return n;
}

export const metin = (ad: string, enAz: number, enCok: number) =>
  z.string(`${ad} zorunludur.`).trim()
    .min(enAz, enAz === 1 ? `${ad} zorunludur.` : `${ad} en az ${enAz} karakter olmalıdır.`)
    .max(enCok, `${ad} en fazla ${enCok} karakter olabilir.`);

export const para = (ad: string) =>
  z.coerce.number(`${ad} bir sayı olmalıdır.`)
    .positive(`${ad} sıfırdan büyük olmalıdır.`)
    .max(9_999_999, `${ad} çok yüksek.`)
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, `${ad} en fazla iki ondalık basamak içerebilir.`);

export const hataYakala: ErrorRequestHandler = (hata, _req, res, _next) => {
  if (hata instanceof ApiHatasi) {
    res.status(hata.durum).json({ mesaj: hata.message, kod: hata.kod, ...hata.ek });
    return;
  }
  if (hata instanceof Prisma.PrismaClientKnownRequestError) {
    if (hata.code === 'P2002') {
      res.status(409).json({ mesaj: 'Bu kayıt zaten var.' });
      return;
    }
    if (hata.code === 'P2003') {
      res.status(409).json({ mesaj: 'Bu kayıt başka kayıtlarda kullanıldığı için işlem yapılamadı.' });
      return;
    }
    if (hata.code === 'P2028' || hata.code === 'P2034') {
      res.status(409).json({ mesaj: 'İşlem yoğunluk nedeniyle tamamlanamadı. Lütfen tekrar deneyin.' });
      return;
    }
  }
  if (hata?.type === 'entity.parse.failed' || hata?.type === 'entity.too.large') {
    res.status(400).json({ mesaj: 'İstek gövdesi okunamadı.' });
    return;
  }
  console.error(hata);
  res.status(500).json({ mesaj: 'Beklenmeyen bir hata oluştu. Lütfen daha sonra tekrar deneyin.' });
};
