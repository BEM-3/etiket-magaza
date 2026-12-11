export const DAKIKA = 60_000;
export const SAAT = 60 * DAKIKA;
export const GUN = 24 * SAAT;

export const ekle = (tarih: Date, ms: number) => new Date(tarih.getTime() + ms);

// Türkiye yıl boyunca UTC+3 kullanır.
const TR_FARK = 3 * SAAT;
const trGun = (tarih: Date) => new Date(tarih.getTime() + TR_FARK).toISOString().slice(0, 10);

/**
 * Ödemeden sonraki n. iş gününün sonu (Türkiye saatiyle 23:59:59.999).
 * VARSAYIM: BR-09 "3 iş günü içinde" ifadesi üçüncü iş gününün sonu olarak yorumlandı (acik-sorular.md S-08).
 */
export function isGunuSonu(baslangic: Date, isGunu: number, tatiller: Set<string>): Date {
  let gun = new Date(`${trGun(baslangic)}T00:00:00Z`);
  let kalan = isGunu;
  while (kalan > 0) {
    gun = ekle(gun, GUN);
    const haftaGunu = gun.getUTCDay();
    const metin = gun.toISOString().slice(0, 10);
    if (haftaGunu !== 0 && haftaGunu !== 6 && !tatiller.has(metin)) kalan -= 1;
  }
  return new Date(gun.getTime() + GUN - 1 - TR_FARK);
}

/** "2026-12-01" gününün Türkiye saatiyle başlangıcı. */
export const gunBasi = (gun: string) => new Date(`${gun}T00:00:00+03:00`);
export const gunSonu = (gun: string) => new Date(`${gun}T23:59:59.999+03:00`);
export const ayAnahtari = (tarih: Date) => trGun(tarih).slice(0, 7);
export const gunAnahtari = trGun;
