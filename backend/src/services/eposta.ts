import nodemailer from 'nodemailer';
import { db } from '../db.js';
import { ortam } from '../ortam.js';

const tasiyici = nodemailer.createTransport({
  host: ortam.SMTP_HOST,
  port: ortam.SMTP_PORT,
  secure: false,
  ignoreTLS: true,
  connectionTimeout: 3000,
});

/** Testlerin ve geliştiricinin görebilmesi için son gönderimler. */
export const sonEpostalar: { kime: string; konu: string; metin: string }[] = [];

/**
 * Üyeye bildirim gönderir. E-posta sunucusu kapalıysa iş akışı durmaz, yalnızca kayda yazılır.
 * Transaction tamamlandıktan sonra çağrılmalıdır.
 */
export async function bildir(kullaniciId: number, konu: string, metin: string): Promise<void> {
  const k = await db.kullanici.findUnique({ where: { kullanici_id: kullaniciId }, select: { eposta: true, ad: true } });
  if (!k) return;
  const icerik = `Merhaba ${k.ad},\n\n${metin}\n\nEtiket`;
  sonEpostalar.push({ kime: k.eposta, konu, metin: icerik });
  if (sonEpostalar.length > 100) sonEpostalar.shift();
  if (process.env.NODE_ENV === 'test') return;
  tasiyici
    .sendMail({ from: ortam.EPOSTA_GONDEREN, to: k.eposta, subject: konu, text: icerik })
    .catch((e: Error) => console.warn(`E-posta gönderilemedi (${konu}): ${e.message}`));
}
