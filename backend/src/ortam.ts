import path from 'node:path';
import { z } from 'zod';

const sema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().default(4000),
  WEB_ADRESI: z.string().default('http://localhost:5180'),
  JWT_GIZLI: z.string().min(32, 'JWT_GIZLI en az 32 karakter olmalıdır.'),
  SIFRELEME_ANAHTARI: z.string().regex(/^[0-9a-f]{64}$/i, 'SIFRELEME_ANAHTARI 64 onaltılık karakter olmalıdır.'),
  KARGO_ANAHTARI: z.string().min(8),
  KARGO_SIMULASYONU: z.enum(['true', 'false']).default('false').transform((d) => d === 'true'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().default(1025),
  EPOSTA_GONDEREN: z.string().default('Etiket <bilgi@etiket.local>'),
  YUKLEME_KLASORU: z.string().default('uploads'),
});

export const ortam = sema.parse(process.env);

const yuklemeKok = path.resolve(import.meta.dirname, '..', ortam.YUKLEME_KLASORU);
/** Vitrin ve ilan görselleri: herkese açık. */
export const GENEL_KLASOR = path.join(yuklemeKok, 'genel');
/** Etiket fotoğrafları kodu gösterir; yalnızca yetkili uçtan okunur (NFR-24). */
export const OZEL_KLASOR = path.join(yuklemeKok, 'ozel');
