# Etiket

Doğrulanmış ikinci el destekli online moda mağazası. Yazılım Lab I, Proje 2. Müşteri: CADY grubu.

Kod bu depoya görev görev aktarılıyor; durum için [docs/ilerleme.md](docs/ilerleme.md).

## Gereksinimler

- Node.js 22 veya üzeri
- PostgreSQL 16: Docker ile (`docker compose up -d`, port 5432) **veya** Docker olmadan (`npm run db:yerel`, `.env` içinde port 5433)

## Kurulum

```bash
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run db:generate
npm run db:migrate          # veritabanı açıkken
npm run dev                 # API :4000, arayüz :5180
```

`.env` repoya eklenmez. `.env.example` içindeki değerler yalnızca yerel demo içindir.

## Denetimler

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
