import { afterAll, describe, expect, it } from 'vitest';
import { db } from '../src/db.js';

afterAll(() => db.$disconnect());

describe('veritabanı şeması (SRS 7.1)', () => {
  it('12 tablo oluşur', async () => {
    const tablolar = await db.$queryRaw<{ ad: string }[]>`
      SELECT table_name AS ad FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name <> '_prisma_migrations'`;
    expect(tablolar).toHaveLength(12);
  });

  it('hiçbir kayda bağlı olmayan görsel reddedilir', async () => {
    await expect(db.gorsel.create({ data: { dosya_yolu: 'x.png' } })).rejects.toThrow('gorsel_tek_fk_check');
  });
});
