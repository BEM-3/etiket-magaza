// Demo veritabanını ve yüklenen görselleri boşaltır; ardından "npm run db:seed" ile yeniden doldurulur.
// Yalnızca yerel veritabanında çalışır. Kullanım: npm run db:sifirla
import { rmSync } from 'node:fs';
import { db } from '../src/db.js';
import { GENEL_KLASOR, OZEL_KLASOR } from '../src/ortam.js';

const { hostname } = new URL(process.env.DATABASE_URL ?? '');
if (!['localhost', '127.0.0.1', '[::1]'].includes(hostname)) {
  console.error(`Güvenlik: yalnızca yerel veritabanı sıfırlanabilir (bulunan: ${hostname}).`);
  process.exit(1);
}
await db.$executeRawUnsafe(
  'TRUNCATE kullanici, kategori, urun, urun_varyant, urun_birimi, ilan, gorsel, siparis, siparis_kalemi, odeme, iade_talebi, sistem_parametresi RESTART IDENTITY CASCADE',
);
for (const k of [GENEL_KLASOR, OZEL_KLASOR]) rmSync(k, { recursive: true, force: true });
console.log('Yerel veritabanı ve görseller boşaltıldı.');
await db.$disconnect();
