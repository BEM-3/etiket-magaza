import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { ortam } from '../ortam.js';

const anahtar = Buffer.from(ortam.SIFRELEME_ANAHTARI, 'hex');

/** AES-256-GCM (NFR-11). Çıktı: base64(iv | etiket | şifreli metin). */
export function sifrele(metin: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', anahtar, iv);
  const govde = Buffer.concat([c.update(metin, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), govde]).toString('base64');
}

export function coz(sifreli: string): string {
  const b = Buffer.from(sifreli, 'base64');
  const d = createDecipheriv('aes-256-gcm', anahtar, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

/** Arayüzde yalnızca son 4 hane (NFR-11). */
export const sonDort = (sifreli: string | null) => (sifreli ? `•••• ${coz(sifreli).slice(-4)}` : null);

// Karışabilen 0/O ve 1/I karakterleri etikette kullanılmaz.
const ALFABE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Kriptografik güvenli, 12 karakterlik etiket kodu (BR-01, NFR-09). */
export function etiketKoduUret(): string {
  let kod = '';
  for (let i = 0; i < 12; i++) kod += ALFABE[randomInt(ALFABE.length)];
  return kod;
}

/** Elle girilen kodu karşılaştırılabilir hale getirir: "k7qx-m29p 4tra" → "K7QXM29P4TRA". */
export const kodDuzenle = (girilen: string) => girilen.replace(/[\s-]/g, '').toUpperCase();
export const kodBicimiUygun = (kod: string) => /^[A-Z0-9]{12}$/.test(kod);

/** IBAN: TR + 24 rakam, mod-97 = 1 (NFR-25). */
export function ibanGecerli(girilen: string): boolean {
  const iban = girilen.replace(/\s/g, '').toUpperCase();
  if (!/^TR\d{24}$/.test(iban)) return false;
  // T=29, R=27; ilk dört karakter sona alınır.
  return BigInt(`${iban.slice(4)}2927${iban.slice(2, 4)}`) % 97n === 1n;
}

/** TC kimlik numarası: 11 hane, 10. ve 11. hane kontrol basamağı (NFR-25). */
export function tcGecerli(tc: string): boolean {
  if (!/^[1-9]\d{10}$/.test(tc)) return false;
  const h = [...tc].map(Number);
  const tek = h[0] + h[2] + h[4] + h[6] + h[8];
  const cift = h[1] + h[3] + h[5] + h[7];
  const onuncu = (((tek * 7 - cift) % 10) + 10) % 10;
  const onbirinci = (h.slice(0, 10).reduce((a, b) => a + b, 0)) % 10;
  return h[9] === onuncu && h[10] === onbirinci;
}

/** Gizli değerleri zamanlama sızıntısı olmadan karşılaştırır. */
export function gizliEsit(a: string, b: string): boolean {
  const oz = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(oz(a), oz(b));
}

/** Alıcı ve satıcı birbirini yalnızca "Ayşe Y." olarak görür (NFR-12). */
export const gizliAd = (k: { ad: string; soyad: string }) =>
  `${k.ad} ${k.soyad.charAt(0).toLocaleUpperCase('tr-TR')}.`;
