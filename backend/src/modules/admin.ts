// PROJ-28, PROJ-29 — FR-40, FR-41, FR-44, FR-45, BR-14, BR-17, NFR-14, NFR-22
import type { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { dogrula, idOku, metin } from '../middleware/dogrula.js';
import { requireRole } from '../middleware/kimlik.js';
import { bildir } from '../services/eposta.js';
import { OZEL_KLASOR } from '../ortam.js';
import { ozelDosyaAdi } from '../services/gorsel.js';
import { bulunamadi, cakisma, gecersiz } from '../services/hata.js';
import { aktifIlanlariKaldir, aliciHakliIadesiniTamamla, islemBaslat, kilitle, teslimatiOnayla, uyariYaz } from '../services/islemler.js';
import { odemeServisi } from '../services/odeme.js';
import { parametreHatasi, PARAMETRELER, tutarlilikHatasi, type ParametreKodu } from '../services/parametre.js';
import { BCRYPT_COST, epostaBosMu, kisiSemasi } from './kimlik.js';

export const adminYollari = Router();
adminYollari.use(requireRole('ADMIN'));

// --- Kullanıcılar (FR-44) ---

const kullaniciSecimi = {
  kullanici_id: true, ad: true, soyad: true, eposta: true, telefon: true, rol: true,
  hesap_durumu: true, uyari_sayisi: true, kayit_tarihi: true,
} satisfies Prisma.KullaniciSelect;

const personelRolu = z.enum(['KATALOG', 'DEPO', 'ADMIN'], 'Personel rolü Katalog Yöneticisi, Depo Görevlisi veya Admin olabilir.');

adminYollari.get('/kullanicilar', async (_req, res) => {
  res.json(await db.kullanici.findMany({ select: kullaniciSecimi, orderBy: { kullanici_id: 'asc' } }));
});

adminYollari.post('/personel', async (req, res) => {
  const { sifre, ...v } = dogrula(z.object({ ...kisiSemasi, rol: personelRolu }), req.body);
  await epostaBosMu(v.eposta);
  res.status(201).json(await db.kullanici.create({
    data: { ...v, sifre_hash: await bcrypt.hash(sifre, BCRYPT_COST), eposta_dogrulandi: true },
    select: kullaniciSecimi,
  }));
});

async function kullaniciBul(id: number) {
  const k = await db.kullanici.findUnique({ where: { kullanici_id: id } });
  if (!k) throw bulunamadi('Kullanıcı bulunamadı.');
  return k;
}

adminYollari.patch('/personel/:id/rol', async (req, res) => {
  const id = idOku(req);
  const { rol } = dogrula(z.object({ rol: personelRolu }), req.body);
  const k = await kullaniciBul(id);
  if (k.rol === 'UYE') throw gecersiz('Üye hesabına personel rolü verilemez; personel için ayrı hesap açın.');
  if (id === req.kullanici!.kullanici_id) throw gecersiz('Kendi rolünüzü değiştiremezsiniz.');
  res.json(await db.kullanici.update({ where: { kullanici_id: id }, data: { rol }, select: kullaniciSecimi }));
});

adminYollari.post('/uyeler/:id/askiya-al', async (req, res) => {
  const id = idOku(req);
  const { gerekce } = dogrula(z.object({ gerekce: metin('Gerekçe', 5, 500) }), req.body);
  await kullaniciBul(id);
  await islemBaslat(async (tx) => {
    await kilitle(tx, 'kullanici', id);
    const k = await tx.kullanici.findUniqueOrThrow({ where: { kullanici_id: id } });
    if (k.rol !== 'UYE') throw gecersiz('Yalnızca üye hesapları askıya alınabilir.');
    if (k.hesap_durumu !== 'AKTIF') throw cakisma('Bu hesap aktif değil.');
    await tx.kullanici.update({ where: { kullanici_id: id }, data: { hesap_durumu: 'ASKIDA' } });
    await aktifIlanlariKaldir(tx, id);
  });
  await bildir(id, 'Hesabınız askıya alındı', `Hesabınız yönetici tarafından askıya alındı. Gerekçe: ${gerekce}`);
  res.json({ mesaj: 'Hesap askıya alındı ve aktif ilanları kaldırıldı.' });
});

adminYollari.post('/uyeler/:id/askiyi-kaldir', async (req, res) => {
  const id = idOku(req);
  await kullaniciBul(id);
  const { count } = await db.kullanici.updateMany({
    where: { kullanici_id: id, hesap_durumu: 'ASKIDA' },
    data: { hesap_durumu: 'AKTIF' },
  });
  if (!count) throw cakisma('Bu hesap askıda değil.');
  await bildir(id, 'Hesabınız yeniden açıldı', 'Hesabınızın askısı kaldırıldı. Giriş yapabilirsiniz.');
  res.json({ mesaj: 'Askı kaldırıldı.' });
});

// --- Sistem parametreleri (FR-45) ---

adminYollari.get('/parametreler', async (_req, res) => {
  const satirlar = await db.sistemParametresi.findMany({ include: { guncelleyen: { select: { ad: true, soyad: true } } } });
  const sira = Object.keys(PARAMETRELER);
  res.json(satirlar.sort((a, b) => sira.indexOf(a.kod) - sira.indexOf(b.kod)).map(({ guncelleyen, ...s }) => ({
    ...s,
    guncelleyen: guncelleyen ? `${guncelleyen.ad} ${guncelleyen.soyad}` : null,
  })));
});

adminYollari.put('/parametreler/:kod', async (req, res) => {
  const kod = String(req.params.kod);
  if (!Object.hasOwn(PARAMETRELER, kod)) throw bulunamadi('Böyle bir parametre yok.');
  const { deger } = dogrula(z.object({ deger: z.string('Değer zorunludur.').trim().max(2000, 'Değer çok uzun.') }), req.body);
  const hata = parametreHatasi(kod as ParametreKodu, deger);
  if (hata) throw gecersiz(hata);
  const hepsi = Object.fromEntries((await db.sistemParametresi.findMany()).map((p) => [p.kod, p.deger]));
  const celiski = tutarlilikHatasi({ ...hepsi, [kod]: deger });
  if (celiski) throw gecersiz(celiski);
  res.json(await db.sistemParametresi.update({
    where: { kod },
    data: { deger, guncelleyen_id: req.kullanici!.kullanici_id, guncelleme_tarihi: new Date() },
  }));
});

// --- Kod uyuşmazlıkları (FR-40) ---

adminYollari.get('/uyusmazliklar', async (req, res) => {
  const { durum } = dogrula(z.object({ durum: z.enum(['bekleyen', 'sonuclanan']).default('bekleyen') }), req.query);
  const kayitlar = await db.iadeTalebi.findMany({
    where: durum === 'bekleyen'
      ? { iade_tipi: 'KOD_UYUSMAZLIGI', iade_durumu: 'ADMIN_INCELEMESINDE' }
      : { iade_tipi: 'KOD_UYUSMAZLIGI', karar_tarihi: { not: null }, iade_durumu: { not: 'ADMIN_INCELEMESINDE' } },
    include: { kalem: { include: { varyant: { include: { urun: { select: { ad: true } } } } } }, karar_veren: true },
    orderBy: { acilis_tarihi: 'desc' },
  });
  res.json(kayitlar.map((i) => ({
    iade_id: i.iade_id,
    siparis_id: i.siparis_id,
    urun: i.kalem.varyant.urun.ad,
    iade_durumu: i.iade_durumu,
    acilis_tarihi: i.acilis_tarihi,
    karar_tarihi: i.karar_tarihi,
    karar_veren: i.karar_veren ? `${i.karar_veren.ad} ${i.karar_veren.soyad}` : null,
  })));
});

adminYollari.get('/uyusmazliklar/:id', async (req, res) => {
  const i = await db.iadeTalebi.findFirst({
    where: { iade_id: idOku(req), iade_tipi: 'KOD_UYUSMAZLIGI', iade_durumu: { not: 'ACIK' } },
    include: {
      gorseller: { orderBy: { sira: 'asc' } },
      karar_veren: true,
      siparis: { include: { alici: true, satici: true, odeme: true } },
      kalem: { include: { birim: true, varyant: { include: { urun: true } } } },
    },
  });
  if (!i) throw bulunamadi('Uyuşmazlık kaydı bulunamadı.');
  const kisi = (k: { ad: string; soyad: string; uyari_sayisi: number }) => ({ ad: `${k.ad} ${k.soyad}`, uyari_sayisi: k.uyari_sayisi });
  res.json({
    iade_id: i.iade_id,
    siparis_id: i.siparis_id,
    iade_durumu: i.iade_durumu,
    urun: { ad: i.kalem.varyant.urun.ad, beden: i.kalem.varyant.beden, renk: i.kalem.varyant.renk },
    alici: kisi(i.siparis.alici),
    satici: kisi(i.siparis.satici!),
    beklenen_kod: i.kalem.birim!.etiket_kodu,
    girilen_kodlar: i.girilen_kodlar?.split(',') ?? [],
    tutar: i.siparis.odeme!.tutar,
    kargo_ucreti: i.siparis.odeme!.kargo_ucreti,
    odeme_durumu: i.siparis.odeme!.odeme_durumu,
    satici_kod_onayi: i.satici_kod_onayi,
    iade_kargo_takip_no: i.iade_kargo_takip_no,
    gorseller: i.gorseller.map((g) => g.gorsel_id),
    karar_gerekcesi: i.karar_gerekcesi,
    karar_veren: i.karar_veren ? `${i.karar_veren.ad} ${i.karar_veren.soyad}` : null,
    karar_tarihi: i.karar_tarihi,
    acilis_tarihi: i.acilis_tarihi,
  });
});

// Etiket fotoğrafı kodu gösterdiği için yalnızca yöneticiye açılır.
adminYollari.get('/uyusmazliklar/:id/gorseller/:gorselId', async (req, res) => {
  const g = await db.gorsel.findFirst({ where: { gorsel_id: idOku(req, 'gorselId'), iade_id: idOku(req) } });
  if (!g) throw bulunamadi('Görsel bulunamadı.');
  res.set('Cache-Control', 'private, no-store').sendFile(ozelDosyaAdi(g.dosya_yolu), { root: OZEL_KLASOR });
});

adminYollari.post('/uyusmazliklar/:id/karar', async (req, res) => {
  const id = idOku(req);
  const v = dogrula(
    z.object({ karar: z.enum(['ALICI', 'SATICI'], 'Kararı seçin.'), gerekce: metin('Gerekçe', 10, 1000) }),
    req.body,
  );
  const on = await db.iadeTalebi.findUnique({ where: { iade_id: id } });
  if (!on || on.iade_tipi !== 'KOD_UYUSMAZLIGI') throw bulunamadi('Uyuşmazlık kaydı bulunamadı.');

  const sonuc = await islemBaslat(async (tx) => {
    await kilitle(tx, 'siparis', on.siparis_id);
    const iade = await tx.iadeTalebi.findUniqueOrThrow({ where: { iade_id: id }, include: { siparis: true, kalem: true } });
    if (iade.iade_durumu !== 'ADMIN_INCELEMESINDE') throw cakisma('Bu uyuşmazlık karar beklemiyor.');
    const ortak = {
      karar_veren_id: req.kullanici!.kullanici_id,
      karar_tarihi: new Date(),
      karar_gerekcesi: iade.karar_gerekcesi ? `${iade.karar_gerekcesi}\n— İkinci karar: ${v.gerekce}` : v.gerekce,
    };
    const { alici_id, satici_id } = iade.siparis;

    if (v.karar === 'SATICI') {
      await tx.iadeTalebi.update({ where: { iade_id: id }, data: { ...ortak, iade_durumu: 'REDDEDILDI' } });
      await teslimatiOnayla(tx, iade.siparis_id);
      await uyariYaz(tx, alici_id);
      return { alici_id, satici_id: satici_id!, iade: null };
    }
    if (iade.satici_kod_onayi === false) {
      // İkinci inceleme: ürün zaten satıcıya dönmüş, kodu eşleşmemişti (BR-16).
      // VARSAYIM: alıcı yine haklı bulunursa ödeme doğrudan iade edilir (acik-sorular.md S-10).
      await tx.iadeTalebi.update({ where: { iade_id: id }, data: ortak });
      return { alici_id, satici_id: satici_id!, iade: await aliciHakliIadesiniTamamla(tx, id, false) };
    }
    // BR-14: alıcı ürünü geri gönderir; ödeme, satıcı kodu doğrulayınca iade edilir.
    await tx.iadeTalebi.update({ where: { iade_id: id }, data: { ...ortak, iade_durumu: 'URUN_YOLDA' } });
    await tx.siparis.update({ where: { siparis_id: iade.siparis_id }, data: { siparis_durumu: 'IADE_SURECINDE' } });
    await tx.urunBirimi.update({ where: { birim_id: iade.kalem.birim_id! }, data: { birim_durumu: 'IADE_SURECINDE' } });
    return { alici_id, satici_id: satici_id!, iade: null };
  });

  if (sonuc.iade) await odemeServisi.iadeEt(sonuc.iade.ref, sonuc.iade.iadeTutari);
  const no = `#${on.siparis_id}`;
  const metni = v.karar === 'ALICI' ? 'Alıcı haklı bulundu.' : 'Satıcı haklı bulundu; teslimat onaylanmış sayıldı.';
  await bildir(sonuc.alici_id, `Uyuşmazlık sonuçlandı (${no})`, `${metni} Gerekçe: ${v.gerekce}`);
  await bildir(sonuc.satici_id, `Uyuşmazlık sonuçlandı (${no})`, `${metni} Gerekçe: ${v.gerekce}`);
  res.json({ mesaj: 'Karar kaydedildi.' });
});
