import { defineConfig } from 'vitest/config';

export const TEST_PORTU = 5439;
const url = process.env.TEST_DATABASE_URL ?? `postgresql://etiket:etiket_test@localhost:${TEST_PORTU}/etiket_test?schema=public`;

export default defineConfig({
  test: {
    globalSetup: './tests/genel-kurulum.ts',
    // Testler aynı veritabanını paylaştığı için dosyalar sırayla çalışır.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: url,
      JWT_GIZLI: 'yalnizca-test-icin-kullanilan-gizli-anahtar',
      SIFRELEME_ANAHTARI: 'ab'.repeat(32),
      KARGO_ANAHTARI: 'test-kargo-anahtari',
      KARGO_SIMULASYONU: 'true',
      YUKLEME_KLASORU: '.yerel-db/test-uploads',
    },
  },
});
