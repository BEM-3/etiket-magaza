# MVP kapsamı

> **Durum: TASLAK.** Müşteri (CADY) ve ders sorumlusu henüz onaylamadı. Onay, Toplantı 1 tutanağına işlenecek.

## Zorunlu şartlar

- **4 rol:** Üye, Katalog Yöneticisi, Depo Görevlisi, Admin.
- **3 uçtan uca akış:**
  1. Mağaza satışı: katalog → stok ve kod → sepet ve emanetli ödeme → depo hazırlığı → teslim → gardırop
  2. Kod doğrulamalı ikinci el ilan
  3. İkinci el satın alma, kargo ve kodla teslimat onayı
- **Dashboard:** dört rol, tarih aralığı, CSV.

## Kapsamdaki gereksinimler

- FR-01, 03, 05–13, 15–18, 20–36, 40–45
- FR-39'un yalnızca BR-14 dalı (aşağıda)
- BR-01–14, 16–22, 25–30
- NFR-02, 04–07, 09–17, 21–25 (NFR-13'ün hesap silme kısmı hariç)

### Taslağa göre eklenenler

Ekibin ilk taslağında olmayıp kapsamdaki görevler için zorunlu olanlar:

| Kimlik | Neden gerekli |
|---|---|
| FR-40, FR-41, BR-14, BR-17 | PROJ-29 bunları uygular |
| FR-39 ve BR-16 (yalnızca "alıcı haklı" dalı) | Bu olmadan "alıcı haklı" kararında ödeme süresiz emanette kalır |
| NFR-02, NFR-13 | PROJ-21 ve PROJ-06'da geçer |
| NFR-14 | Kayıtlar silinmez, yalnızca durumları güncellenir |

## Ertelenenler

| Gereksinim | Öncelik | Gerekçe |
|---|---|---|
| FR-02 e-posta doğrulama | Orta | Akışları engellemez; vakit kalırsa Mailpit ile eklenir |
| FR-04 şifre sıfırlama | Orta | Aynı |
| FR-14 etiket PDF'i | Orta | Kodlar depo ekranında listelenir |
| FR-19, FR-37, BR-24 mağaza iadesi | **Yüksek** | Süre; BR-05 feragat kontrolü yapıldı, iade kaydı açılmıyor. **Müşteri onayı gerekir** |
| FR-38, BR-15 durum iadesi | **Yüksek** | Süre. **Müşteri onayı gerekir** |
| FR-46 hesap silme | Orta | Devam eden sipariş ve hakediş kontrolleri FR-47'ye bağlı |
| FR-47, BR-23 haftalık hakediş aktarımı | **Yüksek** | Gerçek ödeme servisi gerektirir; hakedişler SERBEST olarak görünür. **Müşteri onayı gerekir** |
| NFR-01, NFR-03 yük testi | – | Canlı ortam gerektirir |
| NFR-08 HTTPS | – | Canlı ortam gerektirir |
| NFR-18 tarayıcı uyumu | – | Yalnızca Chromium'da denendi |
| NFR-19, NFR-20 çalışma süresi ve yedek | – | Canlı ortam gerektirir |
| Gerçek ödeme ve kargo servisi | – | Taklit servis kullanıldı |
