# Test raporu

- **Son çalıştırma:** 15.12.2026, `npm test`
- **Sonuç:** 8 dosya, 113 test, **113 geçti**
- **Ortam:** Windows 11, Node 24, PostgreSQL 16 (gömülü), Vitest 4

## Senaryolar

| Kod | Senaryo | Beklenen | Sonuç | Dosya |
|---|---|---|---|---|
| TC-01 | Aynı e-posta ile ikinci kayıt | 409, Türkçe mesaj | Geçti | kimlik |
| TC-02 | Rakamsız şifre | 400 | Geçti | kimlik |
| TC-03 | Üye rolüyle admin ucu | 403 | Geçti | kimlik |
| TC-04 | 5 hatalı giriş | 15 dk kilit | Geçti | kimlik |
| TC-05 | Farklı varyantın kodunu bağlama | Reddedilir | Geçti | magaza |
| TC-06 | Başkasının kodu ve kayıtsız kod | Birebir aynı yanıt | Geçti | ikinci-el |
| TC-07 | 2.200 TL ilan (aralık 1.500–2.100) | Reddedilir | Geçti | ikinci-el |
| TC-08 | 1.800 TL satış | Komisyon 270, net 1.530 | Geçti | ikinci-el |
| TC-09 | Kendi ilanını satın alma | 403 | Geçti | ikinci-el |
| TC-10 | Eşzamanlı satın alma | Yalnızca biri başarılı | Geçti | ikinci-el |
| TC-11 | Doğru teslimat kodu | SERBEST, sahiplik alıcıda | Geçti | ikinci-el |
| TC-12 | 3 hatalı teslimat kodu | Uyuşmazlık açılır, kodlar saklanır | Geçti | ikinci-el |
| TC-13 | Gardırop yanıtı | Etiket kodu yok | Geçti | magaza |
| TC-14 | 1.499 ve 1.500 TL sepet | 60 ve 0 TL kargo | Geçti | magaza |
| TC-15 | Geçersiz IBAN ve TC | Kaydedilmez | Geçti | ikinci-el |

Ek testler: sağlık ucu ve Türkçe 404, veritabanı şeması ve CHECK kısıtları, rol ara katmanı, rol matrisi, eşzamanlı hatalı giriş/kod denemeleri, son stoğa çift ödeme, tekrarlanan ödeme sonucu, rezervasyon süresi, BR-09 iptali, otomatik onay ve hatırlatma, uyuşmazlık kararları, dashboard ve CSV.

## Elle denenenler (30.11.2026, masaüstü uygulamasının Chromium tabanlı tarayıcısı)

| Akış | Sonuç |
|---|---|
| Mağaza: sepet, ödeme, depoda yanlış ve doğru parça, kargo | Geçti |
| İkinci el: feragat uyarısı, aralık dışı fiyat, fotoğraflı ilan | Geçti |
| İkinci el: rezervasyon, ödeme, satıcı kargosu, teslim simülasyonu | Geçti |
| Teslimat onayı: hatalı kod, sonra doğru kod | Geçti |
| Admin: panel, uyuşmazlık kararı | Geçti |
| 360 / 768 / 1920 px yatay taşma | Düzeltme sonrası geçti (H-04) |

**Temiz kurulum (30.11.2026):** Kaynak ayrı bir klasöre kopyalandı; `npm ci`, `db:generate`, `db:yerel`, `db:kur`, lint, tip denetimi, 106 test, derleme ve API açılışı geçti. `db:generate` ilk çağrıda bir kez hata verdi, sonraki iki çağrıda vermedi; nedeni belirlenemedi (Prisma motoru indirmesi yavaş ağda takılabiliyor, komutu yinelemek yeterli oldu).

**Denenmeyenler:** Firefox, Safari ve Edge; gerçek telefon; e-postanın Mailpit'te görünmesi; `docker compose` (geliştirme bilgisayarında Docker açılmıyor).

**CI:** GitHub Actions her PR'da lint, tip denetimi, testler ve derlemeyi çalıştırır.

## Bulunan hatalar

Bu hatalar kod depoya aktarılmadan önce bulunup düzeltildi; ayrı `fix/` PR'ı yoktur. Kayıt için her biri `bug` etiketli bir issue olarak açılıp kapatıldı (PROJ-32).

| No | Hata | Nasıl bulundu | Düzeltme | Yeniden test | Issue |
|---|---|---|---|---|---|
| H-01 | Yükleme klasörünün yolunda noktalı bir klasör varsa etiket fotoğrafı 404 veriyor | Otomatik test (admin) | `sendFile` kök klasörle çağrılıyor | Geçti | #51 |
| H-02 | Arayüz boş sayfa: `useEffect` içinde `window.scrollTo` sonucu döndürülüyor | Tarayıcı | Efekt değer döndürmüyor | Geçti | #52 |
| H-03 | Geliştirme sunucusu açılmıyor: kökte Vite 8, arayüzde Vite 7 | Tarayıcı | Sürümler eşitlendi | Geçti | #53 |
| H-04 | 360 px'te dört sayfa yatay kayıyor (İlanlarım, Katalog, Kullanıcılar, Parametreler) | Taşma denetimi | Tablo kabı ve form genişlikleri | Geçti | #54 |
| H-05 | Sipariş oluştuktan sonra bildirim hata verirse ödeme yanlışlıkla iade ediliyordu | Kod incelemesi (ilk çalıştırmadan önce) | Bildirim, iade bloğunun dışına alındı | Otomatik testi yok | #55 |
| H-06 | Ödeme sayfasından geri dönen alıcı kendi rezervasyonuyla devam edemiyordu | Tarayıcı | "Ödemeye devam et" butonu | Geçti (elle) | #56 |
| H-07 | Windows'ta API çalışırken `npm run build` hata veriyor (`prisma generate` kilitli dosyayı değiştiremiyor) | Derleme | `prisma generate` derlemeden ayrıldı | Geçti | #57 |
