// PROJ-13 ve saf kurallar: kod üretimi, doğrulamalar, iş günü, CSV
import { describe, expect, it } from 'vitest';
import { csv } from '../src/modules/dashboard.js';
import { coz, etiketKoduUret, gizliAd, ibanGecerli, kodDuzenle, sifrele, sonDort, tcGecerli } from '../src/services/guvenlik.js';
import { parametreHatasi, tutarlilikHatasi } from '../src/services/parametre.js';
import { isGunuSonu } from '../src/services/zaman.js';

describe('etiket kodu (BR-01, NFR-09)', () => {
  it('12 harf-rakamdır ve 20.000 üretimde tekrar etmez', () => {
    const kodlar = new Set(Array.from({ length: 20_000 }, etiketKoduUret));
    expect(kodlar.size).toBe(20_000);
    for (const k of kodlar) expect(k).toMatch(/^[A-Z0-9]{12}$/);
  });

  it('elle girilen biçimi düzeltir', () => {
    expect(kodDuzenle(' k7qx-m29p 4tra ')).toBe('K7QXM29P4TRA');
  });
});

describe('IBAN ve TC (NFR-25)', () => {
  it.each(['TR330006100519786457841326', 'tr33 0006 1005 1978 6457 8413 26'])('geçerli IBAN: %s', (i) => expect(ibanGecerli(i)).toBe(true));
  it.each(['TR330006100519786457841327', 'DE89370400440532013000', 'TR33000610051978645784132', ''])('geçersiz IBAN: %s', (i) => expect(ibanGecerli(i)).toBe(false));
  it('geçerli TC', () => expect(tcGecerli('10000000146')).toBe(true));
  it.each(['10000000145', '00000000000', '1234567890', '12345678901', 'abcdefghijk'])('geçersiz TC: %s', (t) => expect(tcGecerli(t)).toBe(false));
});

describe('gizlilik', () => {
  it('şifreleme geri çözülür, aynı metin farklı çıktı verir, yalnızca son 4 hane gösterilir (NFR-11)', () => {
    const a = sifrele('TR330006100519786457841326');
    expect(a).not.toContain('7841326');
    expect(a).not.toBe(sifrele('TR330006100519786457841326'));
    expect(coz(a)).toBe('TR330006100519786457841326');
    expect(sonDort(a)).toBe('•••• 1326');
  });

  it('ad ve soyadın baş harfi (NFR-12)', () => expect(gizliAd({ ad: 'Elif', soyad: 'işler' })).toBe('Elif İ.'));
});

describe('iş günü (BR-09)', () => {
  const sonuc = (bas: string, n: number, tatil: string[] = []) => isGunuSonu(new Date(bas), n, new Set(tatil)).toISOString();
  it('hafta içi: pazartesi + 3 iş günü = perşembe sonu (TR)', () => expect(sonuc('2026-11-30T09:00:00Z', 3)).toBe('2026-12-03T20:59:59.999Z'));
  it('hafta sonunu atlar: perşembe + 3 = salı', () => expect(sonuc('2026-12-03T09:00:00Z', 3)).toBe('2026-12-08T20:59:59.999Z'));
  it('resmî tatili atlar', () => expect(sonuc('2026-12-30T09:00:00Z', 3, ['2027-01-01'])).toBe('2027-01-05T20:59:59.999Z'));
  it('gece yarısından sonra TR gününü esas alır', () => expect(sonuc('2026-11-30T22:30:00Z', 1)).toBe('2026-12-02T20:59:59.999Z'));
});

describe('parametre doğrulama (NFR-22)', () => {
  it('sayı, tam sayı, sınır ve tarih listesi', () => {
    expect(parametreHatasi('TESLIM_ONAY_GUN', '0.01')).toBeNull();
    expect(parametreHatasi('TESLIM_ONAY_GUN', 'yedi')).toContain('sayı');
    expect(parametreHatasi('KOD_DENEME_HAKKI', '2.5')).toContain('tam sayı');
    expect(parametreHatasi('KOMISYON_KADEME_1_ORAN', '2')).toContain('arasında');
    expect(parametreHatasi('RESMI_TATILLER', '2026-10-29, 2027-01-01')).toBeNull();
    expect(parametreHatasi('RESMI_TATILLER', '29.10.2026')).toContain('geçerli bir tarih değil');
  });
  it('çelişen katsayıları yakalar', () => {
    expect(tutarlilikHatasi({ KATSAYI_IYI_MIN: '0.9', KATSAYI_IYI_MAX: '0.5' })).toContain('Alt katsayı');
  });
});

describe('CSV', () => {
  it('kaçış, ondalık virgül ve formül koruması', () => {
    const c = csv({ ad: 'x', basliklar: ['A', 'B'], satirlar: [['a;"b"', 12.5], ['=1+1', -3]] });
    expect(c).toBe('﻿A;B\r\n"a;""b""";12,5\r\n\'=1+1;-3\r\n');
  });
});
