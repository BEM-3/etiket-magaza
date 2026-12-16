# İzlenebilirlik

Durum: **Yapıldı** = kodlandı, otomatik testi geçiyor ve `main`'e birleştirildi · **Kısmi** · **Ertelendi**.

Test dosyaları `backend/tests/` altındadır: B = birim, K = kimlik, M = magaza, İ = ikinci-el, A = admin, sema = veritabanı şeması.

| SRS | Görev | PR | Test | Durum |
|---|---|---|---|---|
| FR-01, NFR-04, NFR-05, NFR-13 (kayıt) | PROJ-06, 09 | #11, #13 | TC-01, TC-02 (K) | Yapıldı |
| FR-02, FR-04 | – | | – | Ertelendi |
| FR-03, NFR-06, NFR-07 | PROJ-07, 09 | #11, #13 | TC-04 (K) | Yapıldı |
| FR-05 | PROJ-08 | #11 | TC-03 (K) | Yapıldı |
| FR-06 | PROJ-07 | #11 | K, A | Yapıldı (S-02) |
| FR-07–FR-11, NFR-21 | PROJ-10 | #10 | M | Yapıldı |
| FR-12 | PROJ-11 | #14 | M, İ | Yapıldı |
| FR-13, BR-01, NFR-09 | PROJ-12 | #18 | B, M | Yapıldı |
| FR-14 | – | | – | Ertelendi |
| FR-15, BR-27 | PROJ-12, 15 | #18, #23 | M | Yapıldı |
| FR-16, FR-17, BR-02, BR-28 | PROJ-17 | #24 | TC-05 (M) | Yapıldı |
| FR-18 | PROJ-17, 18 | #24 | M | Yapıldı |
| FR-19, FR-37, BR-24 | – | | – | Ertelendi |
| FR-20, BR-21, BR-26 | PROJ-14 | #23 | M (API sınırları) | Yapıldı |
| FR-21, BR-22, BR-30 | PROJ-24 | #33 | TC-09, TC-10 (İ) | Yapıldı (S-01) |
| FR-22, NFR-15 | PROJ-15, 24 | #23, #33 | TC-10 (İ), M | Yapıldı |
| FR-23, BR-08, NFR-10 | PROJ-15 | #23 | TC-14 (M) | Yapıldı (S-05) |
| FR-24, BR-13 | PROJ-24 | #33 | TC-08 (İ) | Yapıldı |
| FR-25 | PROJ-16 | #23 | TC-13 (M) | Yapıldı |
| FR-26, NFR-24 | PROJ-19 | #24 | TC-13 (M) | Yapıldı |
| FR-27, NFR-11, NFR-25 | PROJ-20 | #29 | TC-15 (İ), B | Yapıldı |
| FR-28, BR-03–BR-06, NFR-23, NFR-02 | PROJ-21 | #29 | TC-06 (İ) | Yapıldı (S-03) |
| FR-29–FR-31, BR-07, BR-19 | PROJ-22 | #29 | TC-07 (İ) | Yapıldı (S-04) |
| FR-32, NFR-12 | PROJ-23 | #33 | İ | Yapıldı |
| FR-33, BR-09 | PROJ-25 | #33 | İ, B | Yapıldı (S-08) |
| FR-34, FR-35, BR-10, BR-18 | PROJ-26 | #34 | TC-11 (İ) | Yapıldı |
| BR-11 | PROJ-26 | #34 | TC-12 (İ) | Yapıldı (S-16) |
| FR-36, BR-12 | PROJ-26 | #34 | İ | Yapıldı (S-06) |
| FR-38, BR-15 | – | | – | Ertelendi |
| FR-39, BR-16 | PROJ-29 | #37 | A | Kısmi: yalnızca BR-14 dalı |
| FR-40, BR-14, NFR-14 | PROJ-29 | #37 | A | Yapıldı (S-10, S-15) |
| FR-41, BR-17 | PROJ-29 | #37 | İ, A | Yapıldı (S-12) |
| FR-42 | PROJ-30 | #47 | A | Yapıldı (S-13) |
| FR-43, BR-20 | PROJ-27 | #29 | İ | Yapıldı |
| FR-44 | PROJ-28 | #37 | A | Yapıldı |
| FR-45, NFR-22 | PROJ-28 | #37 | A, B | Yapıldı |
| FR-46, FR-47, BR-23 | – | | – | Ertelendi |
| BR-25, BR-29 | PROJ-15, 24 | #23, #33 | TC-14 (M), TC-08 (İ) | Yapıldı |
| NFR-16 | tüm ekranlar | | Elle: 360, 768, 1920 px | Yapıldı (Chromium) |
| NFR-17 | tümü | | Tüm testlerde mesaj kontrolleri | Yapıldı |
| SRS 7.1 (12 tablo, CHECK) | PROJ-03, 04 | #5, #18 | sema | Yapıldı |
