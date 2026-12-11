// Docker olmadan geliştirme için gömülü PostgreSQL 16 (veri: backend/.yerel-db).
// Bağlantı bilgileri .env içindeki DATABASE_URL'den okunur. Ctrl+C ile durur.
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import path from 'node:path';

const url = new URL(process.env.DATABASE_URL ?? '');
const klasor = path.resolve(import.meta.dirname, '../.yerel-db');

const pg = new EmbeddedPostgres({
  databaseDir: klasor,
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  port: Number(url.port || 5432),
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => undefined,
});

if (!existsSync(path.join(klasor, 'PG_VERSION'))) await pg.initialise();
await pg.start();
const ad = url.pathname.slice(1);
try {
  await pg.createDatabase(ad);
  console.log(`"${ad}" veritabanı oluşturuldu.`);
} catch {
  // Veritabanı zaten var.
}
console.log(`PostgreSQL hazır: localhost:${url.port}/${ad} (durdurmak için Ctrl+C)`);

const kapat = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', kapat);
process.on('SIGTERM', kapat);
setInterval(() => undefined, 1 << 30);
