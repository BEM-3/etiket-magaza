# Demo senaryosu (10 dakika)

Hazırlık: `npm run db:sifirla`, ardından `npm run dev`. İki tarayıcı penceresi (biri gizli) açın. Tüm şifreler `Demo1234`.

## 1. Mağaza satışı (3 dk)

1. **Mert** (`mert@etiket.local`): Klasik Trençkot, S / Camel → sepete ekle → adres → ödemeyi onayla. Siparişlerim'de "Hazırlanıyor".
2. **Depo** (`depo@etiket.local`): Stok girişi'nde aynı ürünü seçip "Depodaki kodları listele" ile bir kod alın.
3. Siparişe önce başka bir ürünün kodunu girin: "Yanlış parça" uyarısı (BR-02). Sonra doğru kodu bağlayın.
4. Kargo takip no (ör. `DEMO-000001`) → Kargoya ver → **Teslimi simüle et**.
5. **Mert**: Gardırobum'da parça göründü; etiket kodu hiçbir yerde yok (NFR-24).

## 2. Kod doğrulamalı ikinci el ilan (2,5 dk)

1. **Elif** (`elif@etiket.local`): Gardırobum → İkinci ele çıkar.
2. Feragat: `C6ZC-29RN-CQ6G` (cayma süresi dolmamış kazak) → feragat onayı istenir (BR-05).
3. Sayfayı yenileyin: `K7QX-M29P-4TRA` (trençkot). Ödenen 3.500, mağaza 3.000 → referans 3.000.
4. "Çok iyi" → 1.500–2.100. Fiyata 2.200 yazın: reddedilir (BR-07). 1.800 yazın: net 1.530 TL (BR-13).
5. 3 fotoğraf + açıklama → yayınla.

## 3. Satın alma ve teslimat onayı (2,5 dk)

1. **Mert**: Siparişlerim → Kapüşonlu Şişme Mont. Önce yanlış kod: kalan hak 2'ye düşer (BR-11).
2. Doğru kod `M4NT-88HK-W2XJ`: teslimat onaylandı, mont gardıropta (FR-35).
3. **Elif**: İlanlarım → bekleyen hakediş arttı. "Kargolanmayı bekleyen satışlar" ve son kargo tarihi (BR-09).
4. İsteğe bağlı: Mert, Elif'in yeni ilanında "Satın al" → 15 dakikalık geri sayım (BR-22).

## 4. Yönetim (2 dk)

1. **Admin** (`admin@etiket.local`): panel, aylık ciro grafiği, CSV indir.
2. Uyuşmazlıklar: girilen kodlar, etiket fotoğrafı, gerekçeli karar (FR-40).
3. Parametreler: `KARGO_UCRETSIZ_ESIK` değerini değiştirip sepette etkisini gösterin (NFR-22).

Süreye bağlı kurallar için parametreleri kısaltıp `npm run isler` çalıştırın (ör. `TESLIM_ONAY_GUN` → `0.001`; önce `HATIRLATMA_GUN` → `0`).
