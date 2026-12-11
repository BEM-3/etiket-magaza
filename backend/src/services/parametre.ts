import { db, type Islem } from '../db.js';

type Tanim = { deger: string; aciklama: string; tur: 'sayi' | 'tam' | 'tarihler'; min?: number; max?: number };

const sayi = (deger: string, aciklama: string, min = 0, max = 1_000_000): Tanim => ({ deger, aciklama, tur: 'sayi', min, max });
const tam = (deger: string, aciklama: string, min = 1, max = 100_000): Tanim => ({ deger, aciklama, tur: 'tam', min, max });

/**
 * SRS'teki varsayılan eşikler (NFR-22). Yalnızca seed ve parametre ekranının doğrulaması kullanır;
 * iş kuralları değerleri her zaman SistemParametresi tablosundan okur.
 */
export const PARAMETRELER = {
  SIFRE_HATA_LIMITI: tam('5', 'Hesabı kilitleyen art arda hatalı giriş sayısı (NFR-06)'),
  GIRIS_KILIT_DAKIKA: sayi('15', 'Hatalı giriş kilidinin süresi, dakika (NFR-06)', 0.1, 1440),
  OTURUM_DAKIKA: sayi('30', 'Erişim belirtecinin geçerlilik süresi, dakika (NFR-07)', 1, 1440),

  CAYMA_GUN: sayi('14', 'Mağaza ürünlerinde cayma süresi, gün (BR-05, BR-24)', 0, 365),
  KOD_HATA_LIMITI: tam('5', 'İlan verme özelliğini kilitleyen hatalı kod sayısı (BR-06)'),
  KOD_HATA_SAAT: sayi('24', 'Hatalı kodların sayıldığı süre, saat (BR-06)', 0.01, 720),
  ILAN_KILIT_SAAT: sayi('24', 'İlan verme kilidinin süresi, saat (BR-06)', 0.01, 720),

  KATSAYI_ETIKETLI_YENI_MIN: sayi('0.70', 'Etiketli yeni, alt katsayı (BR-07)', 0, 1),
  KATSAYI_ETIKETLI_YENI_MAX: sayi('0.90', 'Etiketli yeni, üst katsayı (BR-07)', 0, 1),
  KATSAYI_COK_IYI_MIN: sayi('0.50', 'Çok iyi, alt katsayı (BR-07)', 0, 1),
  KATSAYI_COK_IYI_MAX: sayi('0.70', 'Çok iyi, üst katsayı (BR-07)', 0, 1),
  KATSAYI_IYI_MIN: sayi('0.35', 'İyi, alt katsayı (BR-07)', 0, 1),
  KATSAYI_IYI_MAX: sayi('0.55', 'İyi, üst katsayı (BR-07)', 0, 1),
  KATSAYI_KULLANILMIS_MIN: sayi('0.20', 'Kullanılmış, alt katsayı (BR-07)', 0, 1),
  KATSAYI_KULLANILMIS_MAX: sayi('0.40', 'Kullanılmış, üst katsayı (BR-07)', 0, 1),
  ILAN_MIN_FIYAT: sayi('50', 'En düşük ilan fiyatı, TL (BR-19)'),
  FIYAT_DEGISIM_SAAT: sayi('24', 'İki fiyat değişikliği arasındaki süre, saat (BR-20)', 0, 720),

  KOMISYON_KADEME_1_UST: sayi('500', 'Birinci komisyon kademesinin üst sınırı, TL (BR-13)'),
  KOMISYON_KADEME_2_UST: sayi('2000', 'İkinci komisyon kademesinin üst sınırı, TL (BR-13)'),
  KOMISYON_KADEME_1_ORAN: sayi('0.20', 'Birinci kademe komisyon oranı (BR-13)', 0, 1),
  KOMISYON_KADEME_2_ORAN: sayi('0.15', 'İkinci kademe komisyon oranı (BR-13)', 0, 1),
  KOMISYON_KADEME_3_ORAN: sayi('0.12', 'Üçüncü kademe komisyon oranı (BR-13)', 0, 1),

  KARGO_UCRETSIZ_ESIK: sayi('1500', 'Mağaza siparişinde ücretsiz kargo eşiği, TL (BR-25)'),
  KARGO_UCRETI_MAGAZA: sayi('60', 'Mağaza siparişi kargo ücreti, TL (BR-25)'),
  KARGO_UCRETI_IKINCI_EL: sayi('60', 'İkinci el siparişi kargo ücreti, TL (BR-29)'),
  VARYANT_MAX_ADET: tam('10', 'Tek siparişte aynı varyanttan en fazla adet (BR-26)'),

  REZERVASYON_DAKIKA: sayi('15', 'Ödeme adımındaki ilanın rezervasyon süresi, dakika (BR-22)', 0.1, 1440),
  SATICI_KARGO_IS_GUNU: tam('3', 'Satıcının kargoya verme süresi, iş günü (BR-09)', 0, 60),
  RESMI_TATILLER: {
    deger: '2026-10-28,2026-10-29,2027-01-01',
    aciklama: 'İş günü hesabında atlanan resmî tatiller, YYYY-AA-GG virgülle (BR-09)',
    tur: 'tarihler',
  } as Tanim,
  TESLIM_ONAY_GUN: sayi('7', 'Teslimatın otomatik onaylanma süresi, gün (BR-12)', 0, 365),
  HATIRLATMA_GUN: sayi('2', 'Otomatik onaydan kaç gün önce hatırlatma gönderileceği (FR-36)', 0, 365),
  KOD_DENEME_HAKKI: tam('3', 'Teslimat kodu deneme hakkı (BR-11)', 1, 20),
  SATICI_KOD_GUN: sayi('3', 'Geri dönen üründe satıcının kod girme süresi, gün (BR-14, BR-16)', 0, 365),
  UYARI_ASKI_ESIGI: tam('3', 'Hesabı askıya alan uyarı sayısı (BR-17)', 1, 100),

  DUSUK_STOK_ESIGI: tam('5', 'Katalog panelinde düşük stok sayılan eşik (FR-42)', 1, 1000),
} satisfies Record<string, Tanim>;

export type ParametreKodu = keyof typeof PARAMETRELER;

async function ham(kod: ParametreKodu, istemci: Islem): Promise<string> {
  const satir = await istemci.sistemParametresi.findUnique({ where: { kod } });
  if (!satir) throw new Error(`SistemParametresi eksik: ${kod}. "npm run db:seed" komutunu çalıştırın.`);
  return satir.deger;
}

export async function parametre(kod: ParametreKodu, istemci: Islem = db): Promise<number> {
  return Number(await ham(kod, istemci));
}

export async function resmiTatiller(istemci: Islem = db): Promise<Set<string>> {
  const deger = await ham('RESMI_TATILLER', istemci);
  return new Set(deger.split(',').map((t) => t.trim()).filter(Boolean));
}

/** Değer uygunsa null, değilse nedenini açıklayan Türkçe mesaj döner. */
export function parametreHatasi(kod: ParametreKodu, deger: string): string | null {
  const tanim: Tanim = PARAMETRELER[kod];
  if (tanim.tur === 'tarihler') {
    const hatali = deger.split(',').map((t) => t.trim()).filter(Boolean)
      .find((t) => !/^\d{4}-\d{2}-\d{2}$/.test(t) || Number.isNaN(Date.parse(t)));
    return hatali ? `"${hatali}" geçerli bir tarih değil. Tarihleri 2026-10-29 biçiminde, virgülle ayırarak girin.` : null;
  }
  const n = Number(deger);
  if (deger.trim() === '' || !Number.isFinite(n)) return 'Değer bir sayı olmalıdır (ondalık ayırıcı nokta).';
  if (tanim.tur === 'tam' && !Number.isInteger(n)) return 'Değer tam sayı olmalıdır.';
  if (n < tanim.min! || n > tanim.max!) return `Değer ${tanim.min} ile ${tanim.max} arasında olmalıdır.`;
  return null;
}

/** Birbirine bağlı parametrelerin tutarlılığını denetler (ör. alt katsayı ≤ üst katsayı). */
export function tutarlilikHatasi(degerler: Record<string, string>): string | null {
  for (const d of ['ETIKETLI_YENI', 'COK_IYI', 'IYI', 'KULLANILMIS']) {
    if (Number(degerler[`KATSAYI_${d}_MIN`]) > Number(degerler[`KATSAYI_${d}_MAX`]))
      return 'Alt katsayı üst katsayıdan büyük olamaz.';
  }
  if (Number(degerler.KOMISYON_KADEME_1_UST) >= Number(degerler.KOMISYON_KADEME_2_UST))
    return 'Birinci kademenin üst sınırı ikinci kademeninkinden küçük olmalıdır.';
  if (Number(degerler.HATIRLATMA_GUN) > Number(degerler.TESLIM_ONAY_GUN))
    return 'Hatırlatma, otomatik onay süresinden daha önceki bir güne denk gelemez.';
  return null;
}
