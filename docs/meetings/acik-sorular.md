# Müşteriye açık sorular

"Uygulanan varsayım" sütunu, cevap gelene kadar koddaki davranıştır; ilgili yerler kodda `VARSAYIM:` ile işaretlidir. Hiçbiri SRS veri modeline alan eklemez.

| No | SRS | Soru | Uygulanan varsayım | Müşteri cevabı |
|---|---|---|---|---|
| S-01 | FR-21, BR-22 | `Ilan` tablosunda rezervasyonu yapan üye tutulmuyor. Alan eklensin mi? | Eklenmedi. İmzalı ödeme oturumu alıcıyı ve `rezerve_bitis` değerini taşır; ödeme ancak ikisi de eşleşirse kabul edilir | |
| S-02 | FR-06 | Askı nedeni gösterilecek ama alanı yok | Neden uyarı sayısından türetilir; yönetici gerekçesi e-postayla gider | |
| S-03 | NFR-17, NFR-23 | NFR-17'nin örnek mesajı ("başka bir hesaba kayıtlı"), NFR-23'ün gizlediği bilgiyi verir | "Bu kod başka bir hesaba kayıtlı veya geçersiz." | |
| S-04 | BR-07 | "Güncel katalog fiyatı" indirimli fiyatı kapsar mı? | Kapsamaz; `katalog_fiyati` kullanılır | |
| S-05 | BR-08, Bölüm 7 | Mağaza ödemesi ne zaman SERBEST olur? | Cayma süresi iadesiz dolup sipariş TAMAMLANDI olunca | |
| S-06 | BR-11, BR-12 | Kod uyuşmazlığı açıkken otomatik onay işler mi? | İşlemez | |
| S-07 | BR-11, BR-14 | Alıcı etiket fotoğrafını hiç yüklemezse? | Admin fotoğrafsız karar verebilir | |
| S-08 | BR-09 | "3 iş günü içinde" sürenin hangi anı? Resmî tatiller nereden? | Üçüncü iş gününün sonu (23:59, TR saati); tatiller `RESMI_TATILLER` parametresinden | |
| S-09 | – | Kargodan önce mağaza siparişi iptal edilebilir mi? | Hayır, MVP dışı | |
| S-10 | BR-14, BR-16 | Dönen ürünün kodu tutmaz ve admin yine alıcıyı haklı bulursa? Alıcı ürünü hiç göndermezse? | İkinci kararda ödeme doğrudan iade edilir. Gönderilmeyen ürün için süre tanımlanmadı, kayıt açık kalır | |
| S-11 | FR-06, BR-17 | Askıdaki satıcı giremediği için kargo bilgisi giremez; devam eden satışları ne olur? | BR-09 süresi dolunca sipariş iptal olur ve ödeme iade edilir | |
| S-12 | BR-17, FR-44 | Askı kaldırılınca uyarı sayısı sıfırlanır mı? | Sıfırlanmaz; sonraki ilk uyarıda hesap yeniden askıya alınır | |
| S-13 | FR-42 | Ciro kargo ücretini ve iadeleri içerir mi? | Yalnızca ürün tutarı; iade edilen ödemeler düşülür. Komisyon geliri SERBEST olunca sayılır | |
| S-14 | NFR-12 | Satıcı gönderi için alıcının soyadını göremiyor; kargo etiketi nasıl yazılacak? | Yalnızca ad, soyadın baş harfi ve adres gösterilir; kargoya verilince adres gizlenir | |
| S-15 | BR-14, FR-47 | İade kargo ücreti hangi kayıtta tutulur? | İade edilen ödemenin `kesinti_tutari` alanında; düşülmesi FR-47 ile | |
| S-16 | BR-11 | İlk iki hatalı kodun saklanacağı alan yok (kayıt üçüncü hatada açılıyor) | İlk hatada `IadeTalebi` ACIK (taslak) durumunda açılır, kimseye gösterilmez; üçüncü hatada uyuşmazlığa dönüşür | |
| S-17 | FR-42 | Üye dashboard'u emanetteki tutarı da göstersin mi? | Satıcı panelinde "Emanetteki tutar" gösterilir; rapordaki dört gösterge SRS'teki gibidir | |
