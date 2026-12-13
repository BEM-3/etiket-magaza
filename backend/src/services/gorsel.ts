import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { RequestHandler } from 'express';
import multer from 'multer';
import { GENEL_KLASOR, OZEL_KLASOR } from '../ortam.js';
import { gecersiz } from './hata.js';

const EN_FAZLA_BAYT = 5 * 1024 * 1024;

const yukleyici = multer({ storage: multer.memoryStorage(), limits: { fileSize: EN_FAZLA_BAYT, files: 8 } });

/** "gorseller" alanındaki dosyaları belleğe alır; içerik kontrolü gorselleriKaydet içinde yapılır. */
export const gorselAl = (enFazla: number): RequestHandler => (req, res, next) => {
  yukleyici.array('gorseller', enFazla)(req, res, (hata: unknown) => {
    if (hata instanceof multer.MulterError) {
      if (hata.code === 'LIMIT_FILE_SIZE') return next(gecersiz('Her görsel en fazla 5 MB olabilir.'));
      return next(gecersiz(`En fazla ${enFazla} görsel yükleyebilirsiniz.`));
    }
    next(hata);
  });
};

/** Dosya uzantısına veya tarayıcının bildirdiği türe değil, dosyanın imzasına bakar (NFR-21). */
function uzanti(b: Buffer): 'jpg' | 'png' | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  return null;
}

export function gorselleriDenetle(dosyalar: Express.Multer.File[] | undefined, enAz: number, enFazla: number) {
  const liste = dosyalar ?? [];
  if (liste.length < enAz || liste.length > enFazla) {
    throw gecersiz(enAz === enFazla ? `${enAz} görsel yüklemelisiniz.` : `${enAz} ile ${enFazla} arasında görsel yüklemelisiniz.`);
  }
  for (const d of liste) if (!uzanti(d.buffer)) throw gecersiz('Görseller yalnızca JPG veya PNG biçiminde olabilir.');
  return liste;
}

/** Görselleri diske yazar ve veritabanında saklanacak yolları döner. */
export async function gorselleriKaydet(dosyalar: Express.Multer.File[], ozel = false): Promise<string[]> {
  const klasor = ozel ? OZEL_KLASOR : GENEL_KLASOR;
  await mkdir(klasor, { recursive: true });
  return Promise.all(
    dosyalar.map(async (d) => {
      const ad = `${randomUUID()}.${uzanti(d.buffer)}`;
      await writeFile(path.join(klasor, ad), d.buffer);
      return `${ozel ? 'ozel' : 'genel'}/${ad}`;
    }),
  );
}

/** Kayıt başarısız olursa yazılan dosyaları geri alır. */
export async function gorselleriSil(yollar: string[]) {
  await Promise.all(
    yollar.map((y) =>
      unlink(path.join(y.startsWith('ozel/') ? OZEL_KLASOR : GENEL_KLASOR, path.basename(y))).catch(() => undefined),
    ),
  );
}

/** Herkese açık görsel adresi. */
export const gorselAdresi = (yol: string) => `/uploads/${path.basename(yol)}`;
export const ozelDosyaAdi = (yol: string) => path.basename(yol);
