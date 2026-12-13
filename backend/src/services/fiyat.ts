import { DurumDerecesi, Prisma } from '@prisma/client';
import type { Islem } from '../db.js';
import { db } from '../db.js';
import { parametre, type ParametreKodu } from './parametre.js';

type Para = Prisma.Decimal;
const D = (n: Prisma.Decimal.Value) => new Prisma.Decimal(n);
const kurus = (n: Para) => n.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

export const DURUMLAR = Object.values(DurumDerecesi);

export const DURUM_TANIMLARI: Record<DurumDerecesi, { ad: string; tanim: string }> = {
  ETIKETLI_YENI: { ad: 'Etiketli yeni', tanim: 'Hiç giyilmemiş, satış etiketi üzerinde' },
  COK_IYI: { ad: 'Çok iyi', tanim: 'Az giyilmiş, görünür kusur yok' },
  IYI: { ad: 'İyi', tanim: 'Hafif yıpranma var, kusurlar fotoğrafla gösterilmiş' },
  KULLANILMIS: { ad: 'Kullanılmış', tanim: 'Belirgin kullanım izi var' },
};

export type FiyatAraligi = { durum: DurumDerecesi; min: Para; max: Para; uygun: boolean };

type IndirimliUrun = {
  katalog_fiyati: Para;
  indirimli_fiyat: Para | null;
  indirim_baslangic: Date | null;
  indirim_bitis: Date | null;
};

/** Vitrinde geçerli fiyat: tarih aralığındaysa indirimli fiyat (FR-11). */
export function guncelFiyat(urun: IndirimliUrun, simdi = new Date()): Para {
  const { indirimli_fiyat: f, indirim_baslangic: b, indirim_bitis: s } = urun;
  return f && b && s && b <= simdi && simdi <= s ? f : urun.katalog_fiyati;
}

/** BR-07: referans = min(üyenin ödediği, güncel katalog fiyatı). */
export function referansFiyat(odenen: Para, urun: IndirimliUrun): Para {
  // VARSAYIM: "güncel katalog fiyatı" indirimi kapsamaz; katalog_fiyati kullanılır (acik-sorular.md S-04).
  return Prisma.Decimal.min(odenen, urun.katalog_fiyati);
}

/** BR-07 ve BR-19'a göre her ürün durumu için izin verilen aralık. */
export async function fiyatAraliklari(referans: Para, istemci: Islem = db): Promise<FiyatAraligi[]> {
  const altSinir = D(await parametre('ILAN_MIN_FIYAT', istemci));
  return Promise.all(
    DURUMLAR.map(async (durum) => {
      const kMin = await parametre(`KATSAYI_${durum}_MIN` as ParametreKodu, istemci);
      const kMax = await parametre(`KATSAYI_${durum}_MAX` as ParametreKodu, istemci);
      const max = kurus(referans.mul(kMax));
      const min = Prisma.Decimal.max(kurus(referans.mul(kMin)), altSinir);
      return { durum, min, max, uygun: max.gte(altSinir) };
    }),
  );
}

/** BR-13: kademeli komisyon ve satıcının net hakedişi. */
export async function komisyonHesapla(fiyat: Para, istemci: Islem = db) {
  const ust1 = await parametre('KOMISYON_KADEME_1_UST', istemci);
  const ust2 = await parametre('KOMISYON_KADEME_2_UST', istemci);
  const kademe = fiyat.lte(ust1) ? 1 : fiyat.lte(ust2) ? 2 : 3;
  const oran = D(await parametre(`KOMISYON_KADEME_${kademe}_ORAN` as ParametreKodu, istemci));
  const komisyon = kurus(fiyat.mul(oran));
  return { oran, komisyon, net: fiyat.sub(komisyon) };
}

/** Arayüzün tahmini net kazancı hesaplayabilmesi için kademeler. */
export async function komisyonKademeleri(istemci: Islem = db) {
  const [ust1, ust2, o1, o2, o3] = await Promise.all([
    parametre('KOMISYON_KADEME_1_UST', istemci),
    parametre('KOMISYON_KADEME_2_UST', istemci),
    parametre('KOMISYON_KADEME_1_ORAN', istemci),
    parametre('KOMISYON_KADEME_2_ORAN', istemci),
    parametre('KOMISYON_KADEME_3_ORAN', istemci),
  ]);
  return [{ ust: ust1, oran: o1 }, { ust: ust2, oran: o2 }, { ust: null, oran: o3 }];
}

/** BR-25: mağaza siparişi kargo ücreti. */
export async function magazaKargo(urunToplami: Para, istemci: Islem = db): Promise<Para> {
  const esik = await parametre('KARGO_UCRETSIZ_ESIK', istemci);
  return urunToplami.gte(esik) ? D(0) : D(await parametre('KARGO_UCRETI_MAGAZA', istemci));
}
