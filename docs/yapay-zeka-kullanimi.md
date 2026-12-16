# Yapay zekâ kullanımı

Araç: Claude Code (Anthropic). Bütün işlemler ekip üyesinin bilgisayarında, üyenin verdiği komutlarla ve üyenin hesabıyla yapıldı. Bu dosya, proje raporundaki yapay zekâ kullanım beyanının (Bölüm 12.1) repodaki kaydıdır.

## Ne için kullanıldı

| Alan | Yapay zekânın yaptığı | Ekibin rolü |
|---|---|---|
| SRS incelemesi | SRS'in gereksinim gereksinim incelenmesi; açık sorular listesi (S-01–S-17), MVP kapsam taslağı, görev kartları (PROJ-01–35) ve paket planı | Kapsam ve öncelikler ekipte tartışılıp müşteriyle görüşüldü |
| Kod | Uygulamanın kodu 30.11.2026'da yerelde tek oturumda üretildi: veritabanı şeması, API, arayüz, zamanlanmış işler, demo verisi | Kod 14 pakete bölündü. Her paket, sorumlu üye tarafından kendi hesabından incelenip PR olarak açıldı. PR'lar başka bir üyenin onayıyla birleştirildi |
| Testler | 113 otomatik test ve test senaryoları (TC-01–TC-15) | Testler her PR'da CI ile ve üyeler tarafından yerelde çalıştırıldı |
| Hatalar | Geliştirme sırasında bulunan 7 hata (H-01–H-07) ve düzeltmeleri | Hatalar `bug` etiketli issue olarak kaydedildi (#51–#57) |
| Dokümanlar | README, izlenebilirlik tablosu, test raporu, demo senaryosu, PR ve issue şablonları | Paket sorumluları ilgili dokümanı kendi PR'ında inceledi |
| Canlı demo | Sunucu kurulumu ve dağıtım betikleri (https://etiket.cekin.gen.tr) | Ekip tarafından kullanıldı; betikler repoya eklenmedi |
| Rapor | Proje raporunun metni, tabloları, modül ekran görüntüleri ve PDF'i; toplantı tutanaklarının ekibin verdiği bilgilerden yazılması; Trello panosunun kurulması | İçerik ekibin verdiği bilgilere dayanır; ekip tarafından okunup kontrol edildi |

## Ekibin doğrulaması

Üyelerin yapay zekâ çıktısını nasıl kontrol ettiği:

| Üye | Kontrol ettiği | Ne yaptı | Değişiklik |
|---|---|---|---|
| Efe Ahmet Balıkçı | Paket 2, 5, 8, 11, 13 | 11.12 ve 13.12.2026: kodu, demo verisini, stok girişini ve etiket kodu üretimini inceledim; lint, typecheck, test ve build çalıştırdım | Yok |
| Faruk Mutlu | Paket 14 (PR #61) | 16.12.2026: PR'ı inceledim, testlerin ve CI'ın yeşil geçtiğini kontrol ettim, onaylayıp birleştirdim | Yok |
| Mahmut Er | Faz 0, Paket 4, 6, 9, 14 | 16.12.2026: kodu ve README'yi inceledim; lint, typecheck, test ve build çalıştırdım, README adımlarıyla temiz kurulum yaptım | Yok |

## Görev bazlı kayıt

"Ekibin doğrulaması" sütununda, görev sırasında doğrudan not düşülen kontroller yer alır; üyelerin genel kontrolleri yukarıdaki tablodadır.

| Tarih | Görev | Claude Code'un yaptığı | Ekibin doğrulaması (kim, ne zaman, ne değişti) |
|---|---|---|---|
| 30.11.2026 | PROJ-01, 02 | Monorepo iskeleti, docker-compose, `.env.example`, CI ve GitHub şablonları | |
| 30.11.2026 | PROJ-03, 04 | Prisma şeması, migration, parametreler, demo verisi ve çizilmiş görseller | Docmaster64, 13.12.2026: demo seed ve görselleri inceledim, lint, typecheck, test ve build çalıştırdım; değişiklik yok |
| 30.11.2026 | PROJ-05, 34 | SRS incelemesi, açık sorular, kapsam, izlenebilirlik ve demo senaryosu taslakları | |
| 30.11.2026 | PROJ-06–09 | Kayıt, giriş, kilit, rol kontrolü ve ekranları | Docmaster64, 11.12.2026: kodu inceledim, lint, typecheck, test ve build çalıştırdım; değişiklik yok |
| 30.11.2026 | PROJ-10–12 | Katalog, vitrin, depo stok girişi | Docmaster64, 13.12.2026: depo stok girişi ve etiket kodu üretimini inceledim, testleri ve buildi çalıştırdım; değişiklik yok |
| 30.11.2026 | PROJ-13, 31 | Otomatik testler (106 test) | Docmaster64, 13.12.2026: birim ve stok testlerini çalıştırdım; değişiklik yok |
| 30.11.2026 | PROJ-14–19 | Sepet, ödeme, sipariş, depo hazırlık, teslim, gardırop | |
| 30.11.2026 | PROJ-20–27 | Satıcı profili, kod doğrulama, ilan, satın alma, teslimat onayı, zamanlanmış işler | |
| 30.11.2026 | PROJ-28–30 | Admin, uyuşmazlık, dashboard | |
| 30.11.2026 | PROJ-33 | README | |

## Sınırlar ve sorumluluk

- **Gerçek veri:** Yapay zekâya kişisel veri, gerçek şifre veya API anahtarı verilmedi. Demo hesapları ve içlerindeki kişi, IBAN ve TC değerleri kurgudur.
- **Sorumluluk:** Teslim edilen kodun, testlerin ve raporun sorumluluğu ekibe aittir. Yapay zekânın ürettiği her değişiklik `main`'e girmeden önce PR üzerinden incelendi ve CI'dan geçti.
