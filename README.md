# Etiket

Doğrulanmış ikinci el destekli online moda mağazası. Yazılım Lab I, Proje 2. Müşteri: CADY grubu.

Her fiziksel parçanın benzersiz bir etiket kodu vardır. Parçanın kime ait olduğu satın alma anından itibaren izlenir; ikinci elde ödeme, alıcı teslim aldığı ürünün kodunu girene kadar emanette kalır.

## Gereksinimler

- Node.js 22 veya üzeri
- PostgreSQL 16: Docker ile **veya** Docker olmadan (aşağıda)

## Kurulum

```bash
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run db:generate         # API çalışırken değil; Windows dosyayı kilitler
```

Veritabanını iki yoldan biriyle başlatın:

| | Docker ile | Docker olmadan |
|---|---|---|
| Başlat | `docker compose up -d` | `npm run db:yerel` (ayrı terminalde açık kalır) |
| `.env` içindeki port | `5432` (varsayılan) | `5433` olarak değiştirin |
| E-posta kutusu | http://localhost:8025 (Mailpit) | Yok; gönderilemeyen e-postalar API kaydına yazılır |

Ardından:

```bash
npm run db:kur              # migration + demo verisi
npm run dev                 # API :4000, arayüz :5180
```

Arayüz: http://localhost:5180

`npm run db:sifirla` demo verisini baştan kurar (yalnızca yerel veritabanında çalışır).

## Demo hesaplar

Tüm hesapların şifresi `Demo1234`. **Yalnızca yerel demo içindir;** kişiler, IBAN ve TC değerleri kurgudur.

| Rol | E-posta |
|---|---|
| Admin | admin@etiket.local |
| Katalog Yöneticisi | katalog@etiket.local |
| Depo Görevlisi | depo@etiket.local |
| Üye (satıcı) | elif@etiket.local |
| Üye (alıcı) | mert@etiket.local |
| Üye (alıcı ve satıcı) | zeynep@etiket.local |

Sunum akışı ve kullanılacak etiket kodları: [docs/demo-senaryosu.md](docs/demo-senaryosu.md)

## `.env` değişkenleri

| Değişken | Açıklama |
|---|---|
| `DATABASE_URL` | PostgreSQL bağlantısı |
| `PORT`, `WEB_ADRESI` | API portu ve izin verilen arayüz adresi |
| `JWT_GIZLI` | Belirteç imza anahtarı, en az 32 karakter |
| `SIFRELEME_ANAHTARI` | IBAN/TC için AES-256 anahtarı, 64 onaltılık karakter |
| `KARGO_ANAHTARI` | Kargo firmasının teslim bildiriminde gönderdiği `x-kargo-anahtari` |
| `KARGO_SIMULASYONU` | `true` ise depo panelinde "Teslimi simüle et" görünür |
| `SMTP_HOST`, `SMTP_PORT`, `EPOSTA_GONDEREN` | E-posta gönderimi |
| `YUKLEME_KLASORU` | Görsellerin klasörü |

Gerçek anahtarlar repoya eklenmez; `.env` dosyası `.gitignore` içindedir.

## Testler

```bash
npm run lint
npm run typecheck
npm test
```

Testler geçici bir PostgreSQL başlatır, Docker gerekmez. Hazır bir veritabanı kullanmak için `TEST_DATABASE_URL` tanımlayın (bu veritabanının içeriği silinir). Sonuçlar: [docs/test-raporu.md](docs/test-raporu.md)

## Yapı

```
backend/    Express API (src/modules), iş kuralları (src/services), zamanlanmış işler (src/jobs), Prisma
frontend/   React arayüzü (src/pages, src/components)
docs/       kapsam, izlenebilirlik, test raporu, toplantılar, değişiklik istekleri
```

Süreler, oranlar ve katsayılar kodda değil `SistemParametresi` tablosundadır; admin panelinden değiştirilebilir. Zamanlanmış işler dakikada bir çalışır; beklemeden çalıştırmak için `npm run isler`.

## Sınırlar

Ödeme ve kargo servisleri taklittir: kart bilgisi istenmez, tahsilat yapılmaz. Ertelenen gereksinimler ve gerekçeleri: [docs/mvp-kapsam.md](docs/mvp-kapsam.md)
