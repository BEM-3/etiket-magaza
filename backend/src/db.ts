import { Prisma, PrismaClient } from '@prisma/client';

// Para alanları API yanıtlarında sayı olarak dönsün (varsayılan: metin).
Object.defineProperty(Prisma.Decimal.prototype, 'toJSON', {
  value(this: Prisma.Decimal) {
    return this.toNumber();
  },
  configurable: true,
  writable: true,
});

export const db = new PrismaClient();

/** Transaction içinde veya dışında kullanılabilen istemci. */
export type Islem = Prisma.TransactionClient;
