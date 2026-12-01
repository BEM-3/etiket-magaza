import EmbeddedPostgres from 'embedded-postgres';
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** TEST_DATABASE_URL verilmemişse (CI dışında) geçici bir PostgreSQL başlatır; Docker gerekmez. */
export default async function kur() {
  const kok = path.resolve(import.meta.dirname, '..');
  let url = process.env.TEST_DATABASE_URL;
  let pg: EmbeddedPostgres | undefined;
  const klasor = path.join(tmpdir(), `etiket-test-pg-${process.pid}`);

  if (!url) {
    const { TEST_PORTU } = await import('../vitest.config.js');
    url = `postgresql://etiket:etiket_test@localhost:${TEST_PORTU}/etiket_test?schema=public`;
    pg = new EmbeddedPostgres({
      databaseDir: klasor, user: 'etiket', password: 'etiket_test', port: TEST_PORTU, persistent: false,
      initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => undefined,
    });
    await pg.initialise();
    await pg.start();
    await pg.createDatabase('etiket_test');
  }
  const prisma = createRequire(import.meta.url).resolve('prisma/build/index.js');
  execFileSync(process.execPath, [prisma, 'migrate', 'deploy'], { cwd: kok, env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });

  return async () => {
    await pg?.stop();
    rmSync(klasor, { recursive: true, force: true, maxRetries: 5 });
    rmSync(path.join(kok, '.yerel-db/test-uploads'), { recursive: true, force: true });
  };
}
