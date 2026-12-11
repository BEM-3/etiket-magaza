# İzlenebilirlik

Durum: **Yerelde hazır** = yerelde kodlandı ve testi geçiyor, depoya henüz aktarılmadı · **İncelemede** = PR açık · **Yapıldı** = birleştirildi · **Kısmi** · **Ertelendi**. PR sütunu, PR'lar açıldıkça doldurulacak.

Kısaltmalar aktarılacak test dosyalarıdır: B = birim, K = kimlik, M = magaza, İ = ikinci-el, A = admin.

| SRS | Görev | PR | Test | Durum |
|---|---|---|---|---|
| FR-01, NFR-04, NFR-05, NFR-13 (kayıt) | PROJ-06, 09 | | TC-01, TC-02 (K) | Yerelde hazır |
| FR-02, FR-04 | – | | – | Ertelendi |
| FR-03, NFR-06, NFR-07 | PROJ-07, 09 | | TC-04 (K) | Yerelde hazır |
| FR-05 | PROJ-08 | | TC-03 (K) | Yerelde hazır |
| FR-06 | PROJ-07 | | K, A | Yerelde hazır (S-02) |
| FR-07–FR-11, NFR-21 | PROJ-10 | | M | Yerelde hazır |
| FR-12 | PROJ-11 | | M, İ | Yerelde hazır |
| FR-13, BR-01, NFR-09 | PROJ-12 | | B, M | Yerelde hazır |
| FR-14 | – | | – | Ertelendi |
| FR-15, BR-27 | PROJ-12, 15 | | M | Yerelde hazır |
| FR-16, FR-17, BR-02, BR-28 | PROJ-17 | | TC-05 (M) | Yerelde hazır |
| FR-18 | PROJ-17, 18 | | M | Yerelde hazır |
| FR-19, FR-37, BR-24 | – | | – | Ertelendi |
| FR-20, BR-21, BR-26 | PROJ-14 | | M (API sınırları) | Yerelde hazır |
| FR-21, BR-22, BR-30 | PROJ-24 | | TC-09, TC-10 (İ) | Yerelde hazır (S-01) |
| FR-22, NFR-15 | PROJ-15, 24 | | TC-10 (İ), M | Yerelde hazır |
| FR-23, BR-08, NFR-10 | PROJ-15 | | TC-14 (M) | Yerelde hazır (S-05) |
| FR-24, BR-13 | PROJ-24 | | TC-08 (İ) | Yerelde hazır |
| FR-25 | PROJ-16 | | TC-13 (M) | Yerelde hazır |
| FR-26, NFR-24 | PROJ-19 | | TC-13 (M) | Yerelde hazır |
| FR-27, NFR-11, NFR-25 | PROJ-20 | | TC-15 (İ), B | Yerelde hazır |
| FR-28, BR-03–BR-06, NFR-23, NFR-02 | PROJ-21 | | TC-06 (İ) | Yerelde hazır (S-03) |
| FR-29–FR-31, BR-07, BR-19 | PROJ-22 | | TC-07 (İ) | Yerelde hazır (S-04) |
| FR-32, NFR-12 | PROJ-23 | | İ | Yerelde hazır |
| FR-33, BR-09 | PROJ-25 | | İ, B | Yerelde hazır (S-08) |
| FR-34, FR-35, BR-10, BR-18 | PROJ-26 | | TC-11 (İ) | Yerelde hazır |
| BR-11 | PROJ-26 | | TC-12 (İ) | Yerelde hazır (S-16) |
| FR-36, BR-12 | PROJ-26 | | İ | Yerelde hazır (S-06) |
| FR-38, BR-15 | – | | – | Ertelendi |
| FR-39, BR-16 | PROJ-29 | | A | Yerelde hazır, kısmi: yalnızca BR-14 dalı |
| FR-40, BR-14, NFR-14 | PROJ-29 | | A | Yerelde hazır (S-10, S-15) |
| FR-41, BR-17 | PROJ-29 | | İ, A | Yerelde hazır (S-12) |
| FR-42 | PROJ-30 | | A | Yerelde hazır (S-13) |
| FR-43, BR-20 | PROJ-27 | | İ | Yerelde hazır |
| FR-44 | PROJ-28 | | A | Yerelde hazır |
| FR-45, NFR-22 | PROJ-28 | | A, B | Yerelde hazır |
| FR-46, FR-47, BR-23 | – | | – | Ertelendi |
| BR-25, BR-29 | PROJ-15, 24 | | TC-14 (M), TC-08 (İ) | Yerelde hazır |
| NFR-16 | tüm ekranlar | | Elle: 360, 768, 1920 px | Yerelde hazır (Chromium) |
| NFR-17 | tümü | | Tüm testlerde mesaj kontrolleri | Yerelde hazır |
| SRS 7.1 (12 tablo, CHECK) | PROJ-03, 04 | | sema | İncelemede (seed hariç) |
