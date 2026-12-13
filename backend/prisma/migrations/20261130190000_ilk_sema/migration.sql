-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "rol" AS ENUM ('UYE', 'KATALOG', 'DEPO', 'ADMIN');

-- CreateEnum
CREATE TYPE "hesap_durumu" AS ENUM ('AKTIF', 'ASKIDA', 'SILINDI');

-- CreateEnum
CREATE TYPE "urun_durumu" AS ENUM ('TASLAK', 'SATISTA', 'KALDIRILDI');

-- CreateEnum
CREATE TYPE "birim_durumu" AS ENUM ('DEPODA', 'SEVKIYATTA', 'MUSTERIDE', 'ILANDA', 'IADE_SURECINDE');

-- CreateEnum
CREATE TYPE "durum_derecesi" AS ENUM ('ETIKETLI_YENI', 'COK_IYI', 'IYI', 'KULLANILMIS');

-- CreateEnum
CREATE TYPE "ilan_durumu" AS ENUM ('YAYINDA', 'REZERVE', 'SATILDI', 'KALDIRILDI');

-- CreateEnum
CREATE TYPE "siparis_tipi" AS ENUM ('MAGAZA', 'IKINCI_EL');

-- CreateEnum
CREATE TYPE "siparis_durumu" AS ENUM ('ODENDI', 'KARGODA', 'TESLIM_EDILDI', 'TAMAMLANDI', 'IADE_SURECINDE', 'IADE_EDILDI', 'IPTAL');

-- CreateEnum
CREATE TYPE "odeme_durumu" AS ENUM ('EMANETTE', 'SERBEST', 'HAKEDIS_ODENDI', 'IADE_EDILDI');

-- CreateEnum
CREATE TYPE "iade_tipi" AS ENUM ('CAYMA', 'KOD_UYUSMAZLIGI', 'DURUM_UYUSMAZLIGI');

-- CreateEnum
CREATE TYPE "iade_durumu" AS ENUM ('ACIK', 'URUN_YOLDA', 'ADMIN_INCELEMESINDE', 'ONAYLANDI', 'REDDEDILDI');

-- CreateTable
CREATE TABLE "kullanici" (
    "kullanici_id" SERIAL NOT NULL,
    "ad" VARCHAR(60) NOT NULL,
    "soyad" VARCHAR(60) NOT NULL,
    "eposta" VARCHAR(160) NOT NULL,
    "telefon" VARCHAR(20) NOT NULL,
    "sifre_hash" VARCHAR(100) NOT NULL,
    "rol" "rol" NOT NULL DEFAULT 'UYE',
    "hesap_durumu" "hesap_durumu" NOT NULL DEFAULT 'AKTIF',
    "uyari_sayisi" INTEGER NOT NULL DEFAULT 0,
    "iban_sifreli" VARCHAR(200),
    "tc_sifreli" VARCHAR(200),
    "eposta_dogrulandi" BOOLEAN NOT NULL DEFAULT false,
    "kvkk_onay_tarihi" TIMESTAMP(3),
    "giris_hata_sayisi" INTEGER NOT NULL DEFAULT 0,
    "giris_kilit_bitis" TIMESTAMP(3),
    "kod_hata_sayisi" INTEGER NOT NULL DEFAULT 0,
    "kod_hata_baslangic" TIMESTAMP(3),
    "ilan_kilit_bitis" TIMESTAMP(3),
    "kayit_tarihi" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kullanici_pkey" PRIMARY KEY ("kullanici_id")
);

-- CreateTable
CREATE TABLE "kategori" (
    "kategori_id" SERIAL NOT NULL,
    "ad" VARCHAR(60) NOT NULL,
    "ust_kategori_id" INTEGER,

    CONSTRAINT "kategori_pkey" PRIMARY KEY ("kategori_id")
);

-- CreateTable
CREATE TABLE "urun" (
    "urun_id" SERIAL NOT NULL,
    "kategori_id" INTEGER NOT NULL,
    "ad" VARCHAR(120) NOT NULL,
    "aciklama" TEXT NOT NULL,
    "kumas" VARCHAR(200) NOT NULL,
    "katalog_fiyati" DECIMAL(10,2) NOT NULL,
    "indirimli_fiyat" DECIMAL(10,2),
    "indirim_baslangic" TIMESTAMP(3),
    "indirim_bitis" TIMESTAMP(3),
    "urun_durumu" "urun_durumu" NOT NULL DEFAULT 'TASLAK',
    "olusturma_tarihi" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "urun_pkey" PRIMARY KEY ("urun_id")
);

-- CreateTable
CREATE TABLE "urun_varyant" (
    "varyant_id" SERIAL NOT NULL,
    "urun_id" INTEGER NOT NULL,
    "beden" VARCHAR(20) NOT NULL,
    "renk" VARCHAR(30) NOT NULL,

    CONSTRAINT "urun_varyant_pkey" PRIMARY KEY ("varyant_id")
);

-- CreateTable
CREATE TABLE "urun_birimi" (
    "birim_id" SERIAL NOT NULL,
    "varyant_id" INTEGER NOT NULL,
    "etiket_kodu" CHAR(12) NOT NULL,
    "sahip_id" INTEGER,
    "birim_durumu" "birim_durumu" NOT NULL DEFAULT 'DEPODA',
    "olusturma_tarihi" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "urun_birimi_pkey" PRIMARY KEY ("birim_id")
);

-- CreateTable
CREATE TABLE "ilan" (
    "ilan_id" SERIAL NOT NULL,
    "birim_id" INTEGER NOT NULL,
    "satici_id" INTEGER NOT NULL,
    "durum_derecesi" "durum_derecesi" NOT NULL,
    "aciklama" VARCHAR(500) NOT NULL,
    "referans_fiyat" DECIMAL(10,2) NOT NULL,
    "min_fiyat" DECIMAL(10,2) NOT NULL,
    "max_fiyat" DECIMAL(10,2) NOT NULL,
    "fiyat" DECIMAL(10,2) NOT NULL,
    "son_fiyat_degisikligi" TIMESTAMP(3),
    "ilan_durumu" "ilan_durumu" NOT NULL DEFAULT 'YAYINDA',
    "rezerve_bitis" TIMESTAMP(3),
    "olusturma_tarihi" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ilan_pkey" PRIMARY KEY ("ilan_id")
);

-- CreateTable
CREATE TABLE "gorsel" (
    "gorsel_id" SERIAL NOT NULL,
    "dosya_yolu" VARCHAR(200) NOT NULL,
    "sira" INTEGER NOT NULL DEFAULT 0,
    "urun_id" INTEGER,
    "ilan_id" INTEGER,
    "iade_id" INTEGER,

    CONSTRAINT "gorsel_pkey" PRIMARY KEY ("gorsel_id")
);

-- CreateTable
CREATE TABLE "siparis" (
    "siparis_id" SERIAL NOT NULL,
    "alici_id" INTEGER NOT NULL,
    "satici_id" INTEGER,
    "siparis_tipi" "siparis_tipi" NOT NULL,
    "siparis_durumu" "siparis_durumu" NOT NULL DEFAULT 'ODENDI',
    "teslimat_adresi" TEXT NOT NULL,
    "kargo_takip_no" VARCHAR(40),
    "olusturma_tarihi" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "odeme_tarihi" TIMESTAMP(3),
    "kargo_tarihi" TIMESTAMP(3),
    "teslim_tarihi" TIMESTAMP(3),
    "onay_tarihi" TIMESTAMP(3),
    "kod_deneme_sayisi" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "siparis_pkey" PRIMARY KEY ("siparis_id")
);

-- CreateTable
CREATE TABLE "siparis_kalemi" (
    "kalem_id" SERIAL NOT NULL,
    "siparis_id" INTEGER NOT NULL,
    "varyant_id" INTEGER NOT NULL,
    "ilan_id" INTEGER,
    "birim_id" INTEGER,
    "birim_fiyat" DECIMAL(10,2) NOT NULL,
    "cayma_feragat_tarihi" TIMESTAMP(3),

    CONSTRAINT "siparis_kalemi_pkey" PRIMARY KEY ("kalem_id")
);

-- CreateTable
CREATE TABLE "odeme" (
    "odeme_id" SERIAL NOT NULL,
    "siparis_id" INTEGER NOT NULL,
    "tutar" DECIMAL(10,2) NOT NULL,
    "kargo_ucreti" DECIMAL(10,2) NOT NULL,
    "komisyon_orani" DECIMAL(5,4),
    "komisyon_tutari" DECIMAL(10,2),
    "satici_net" DECIMAL(10,2),
    "kesinti_tutari" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "odeme_durumu" "odeme_durumu" NOT NULL DEFAULT 'EMANETTE',
    "odeme_servis_ref" VARCHAR(80) NOT NULL,
    "odeme_tarihi" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "serbest_tarihi" TIMESTAMP(3),
    "hakedis_tarihi" TIMESTAMP(3),

    CONSTRAINT "odeme_pkey" PRIMARY KEY ("odeme_id")
);

-- CreateTable
CREATE TABLE "iade_talebi" (
    "iade_id" SERIAL NOT NULL,
    "siparis_id" INTEGER NOT NULL,
    "kalem_id" INTEGER NOT NULL,
    "iade_tipi" "iade_tipi" NOT NULL,
    "gerekce" TEXT,
    "iade_durumu" "iade_durumu" NOT NULL DEFAULT 'ACIK',
    "iade_tutari" DECIMAL(10,2),
    "girilen_kodlar" VARCHAR(200),
    "iade_kargo_takip_no" VARCHAR(40),
    "urun_teslim_tarihi" TIMESTAMP(3),
    "satici_kod_onayi" BOOLEAN,
    "karar_veren_id" INTEGER,
    "karar_gerekcesi" TEXT,
    "acilis_tarihi" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "karar_tarihi" TIMESTAMP(3),

    CONSTRAINT "iade_talebi_pkey" PRIMARY KEY ("iade_id")
);

-- CreateTable
CREATE TABLE "sistem_parametresi" (
    "kod" VARCHAR(60) NOT NULL,
    "deger" VARCHAR(2000) NOT NULL,
    "aciklama" VARCHAR(300) NOT NULL,
    "guncelleyen_id" INTEGER,
    "guncelleme_tarihi" TIMESTAMP(3),

    CONSTRAINT "sistem_parametresi_pkey" PRIMARY KEY ("kod")
);

-- CreateIndex
CREATE UNIQUE INDEX "kullanici_eposta_key" ON "kullanici"("eposta");

-- CreateIndex
CREATE INDEX "urun_urun_durumu_idx" ON "urun"("urun_durumu");

-- CreateIndex
CREATE UNIQUE INDEX "urun_varyant_urun_id_beden_renk_key" ON "urun_varyant"("urun_id", "beden", "renk");

-- CreateIndex
CREATE UNIQUE INDEX "urun_birimi_etiket_kodu_key" ON "urun_birimi"("etiket_kodu");

-- CreateIndex
CREATE INDEX "urun_birimi_varyant_id_birim_durumu_idx" ON "urun_birimi"("varyant_id", "birim_durumu");

-- CreateIndex
CREATE INDEX "urun_birimi_sahip_id_idx" ON "urun_birimi"("sahip_id");

-- CreateIndex
CREATE INDEX "ilan_ilan_durumu_idx" ON "ilan"("ilan_durumu");

-- CreateIndex
CREATE INDEX "ilan_satici_id_idx" ON "ilan"("satici_id");

-- CreateIndex
CREATE INDEX "siparis_alici_id_idx" ON "siparis"("alici_id");

-- CreateIndex
CREATE INDEX "siparis_satici_id_idx" ON "siparis"("satici_id");

-- CreateIndex
CREATE INDEX "siparis_siparis_tipi_siparis_durumu_idx" ON "siparis"("siparis_tipi", "siparis_durumu");

-- CreateIndex
CREATE INDEX "siparis_kalemi_siparis_id_idx" ON "siparis_kalemi"("siparis_id");

-- CreateIndex
CREATE INDEX "siparis_kalemi_varyant_id_idx" ON "siparis_kalemi"("varyant_id");

-- CreateIndex
CREATE INDEX "siparis_kalemi_birim_id_idx" ON "siparis_kalemi"("birim_id");

-- CreateIndex
CREATE UNIQUE INDEX "odeme_siparis_id_key" ON "odeme"("siparis_id");

-- CreateIndex
CREATE INDEX "iade_talebi_iade_durumu_idx" ON "iade_talebi"("iade_durumu");

-- AddForeignKey
ALTER TABLE "kategori" ADD CONSTRAINT "kategori_ust_kategori_id_fkey" FOREIGN KEY ("ust_kategori_id") REFERENCES "kategori"("kategori_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "urun" ADD CONSTRAINT "urun_kategori_id_fkey" FOREIGN KEY ("kategori_id") REFERENCES "kategori"("kategori_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "urun_varyant" ADD CONSTRAINT "urun_varyant_urun_id_fkey" FOREIGN KEY ("urun_id") REFERENCES "urun"("urun_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "urun_birimi" ADD CONSTRAINT "urun_birimi_varyant_id_fkey" FOREIGN KEY ("varyant_id") REFERENCES "urun_varyant"("varyant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "urun_birimi" ADD CONSTRAINT "urun_birimi_sahip_id_fkey" FOREIGN KEY ("sahip_id") REFERENCES "kullanici"("kullanici_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ilan" ADD CONSTRAINT "ilan_birim_id_fkey" FOREIGN KEY ("birim_id") REFERENCES "urun_birimi"("birim_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ilan" ADD CONSTRAINT "ilan_satici_id_fkey" FOREIGN KEY ("satici_id") REFERENCES "kullanici"("kullanici_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gorsel" ADD CONSTRAINT "gorsel_urun_id_fkey" FOREIGN KEY ("urun_id") REFERENCES "urun"("urun_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gorsel" ADD CONSTRAINT "gorsel_ilan_id_fkey" FOREIGN KEY ("ilan_id") REFERENCES "ilan"("ilan_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gorsel" ADD CONSTRAINT "gorsel_iade_id_fkey" FOREIGN KEY ("iade_id") REFERENCES "iade_talebi"("iade_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siparis" ADD CONSTRAINT "siparis_alici_id_fkey" FOREIGN KEY ("alici_id") REFERENCES "kullanici"("kullanici_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siparis" ADD CONSTRAINT "siparis_satici_id_fkey" FOREIGN KEY ("satici_id") REFERENCES "kullanici"("kullanici_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siparis_kalemi" ADD CONSTRAINT "siparis_kalemi_siparis_id_fkey" FOREIGN KEY ("siparis_id") REFERENCES "siparis"("siparis_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siparis_kalemi" ADD CONSTRAINT "siparis_kalemi_varyant_id_fkey" FOREIGN KEY ("varyant_id") REFERENCES "urun_varyant"("varyant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siparis_kalemi" ADD CONSTRAINT "siparis_kalemi_ilan_id_fkey" FOREIGN KEY ("ilan_id") REFERENCES "ilan"("ilan_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siparis_kalemi" ADD CONSTRAINT "siparis_kalemi_birim_id_fkey" FOREIGN KEY ("birim_id") REFERENCES "urun_birimi"("birim_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "odeme" ADD CONSTRAINT "odeme_siparis_id_fkey" FOREIGN KEY ("siparis_id") REFERENCES "siparis"("siparis_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iade_talebi" ADD CONSTRAINT "iade_talebi_siparis_id_fkey" FOREIGN KEY ("siparis_id") REFERENCES "siparis"("siparis_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iade_talebi" ADD CONSTRAINT "iade_talebi_kalem_id_fkey" FOREIGN KEY ("kalem_id") REFERENCES "siparis_kalemi"("kalem_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iade_talebi" ADD CONSTRAINT "iade_talebi_karar_veren_id_fkey" FOREIGN KEY ("karar_veren_id") REFERENCES "kullanici"("kullanici_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sistem_parametresi" ADD CONSTRAINT "sistem_parametresi_guncelleyen_id_fkey" FOREIGN KEY ("guncelleyen_id") REFERENCES "kullanici"("kullanici_id") ON DELETE SET NULL ON UPDATE CASCADE;


-- SRS 7.1 / Gorsel: urun_id, ilan_id, iade_id alanlarindan tam olarak biri dolu olmalidir
ALTER TABLE "gorsel" ADD CONSTRAINT "gorsel_tek_fk_check" CHECK (num_nonnulls("urun_id", "ilan_id", "iade_id") = 1);
