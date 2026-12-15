// PROJ-20, PROJ-25 — FR-27, FR-33, FR-39 (BR-14 dalı), FR-42, NFR-11, NFR-12, NFR-25
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { dogrula, idOku } from '../middleware/dogrula.js';
import { kendiKaydi, requireRole } from '../middleware/kimlik.js';
import { bildir } from '../services/eposta.js';
import { DURUM_TANIMLARI, komisyonHesapla } from '../services/fiyat.js';
import { gizliAd, gizliEsit, ibanGecerli, kodBicimiUygun, kodDuzenle, sifrele, sonDort, tcGecerli } from '../services/guvenlik.js';
import { bulunamadi, cakisma, gecersiz } from '../services/hata.js';
import { aliciHakliIadesiniTamamla, islemBaslat, kilitle } from '../services/islemler.js';
import { odemeServisi } from '../services/odeme.js';
import { parametre, resmiTatiller } from '../services/parametre.js';
import { ekle, GUN, isGunuSonu, SAAT } from '../services/zaman.js';
import { takipNoBosMu, takipNoSemasi } from './kargo.js';

export const saticiYollari = Router();
saticiYollari.use(requireRole('UYE'));

// --- Profil (FR-27) ---

saticiYollari.get('/profil', (req, res) => {
  const k = req.kullanici!;
  res.json({
    tamam: Boolean(k.iban_sifreli && k.tc_sifreli),
    iban: sonDort(k.iban_sifreli),
    tc: sonDort(k.tc_sifreli),
    ilan_kilit_bitis: k.ilan_kilit_bitis && k.ilan_kilit_bitis > new Date() ? k.ilan_kilit_bitis : null,
  });
});

const profilSemasi = z.object({
  iban: z.string('IBAN zorunludur.').transform((s) => s.replace(/\s/g, '').toUpperCase())
    .refine(ibanGecerli, 'IBAN geçersiz. TR ile başlayan 26 karakterlik IBAN’ınızı kontrol edin.'),
  tc: z.string('TC kimlik numarası zorunludur.').trim()
    .refine(tcGecerli, 'TC kimlik numarası geçersiz. 11 haneyi kontrol edin.'),
});

saticiYollari.put('/profil', async (req, res) => {
  const v = dogrula(profilSemasi, req.body);
  const k = await db.kullanici.update({
    where: { kullanici_id: req.kullanici!.kullanici_id },
    data: { iban_sifreli: sifrele(v.iban), tc_sifreli: sifrele(v.tc) },
  });
  res.json({ tamam: true, iban: sonDort(k.iban_sifreli), tc: sonDort(k.tc_sifreli) });
});

// --- Panel (W6) ---

saticiYollari.get('/panel', async (req, res) => {
  const uyeId = req.kullanici!.kullanici_id;
  const [ilanlar, satislar, iadeler, isGunu, tatiller, kodGun, fiyatSaat] = await Promise.all([
    db.ilan.findMany({
      where: { satici_id: uyeId, ilan_durumu: { in: ['YAYINDA', 'REZERVE'] } },
      include: { birim: { select: { varyant: { include: { urun: { select: { ad: true } } } } } } },
      orderBy: { ilan_id: 'desc' },
    }),
    db.siparis.findMany({
      where: { satici_id: uyeId },
      select: {
        siparis_id: true, siparis_durumu: true, odeme_tarihi: true, kargo_takip_no: true, teslimat_adresi: true, teslim_tarihi: true,
        alici: { select: { ad: true, soyad: true } },
        odeme: { select: { tutar: true, komisyon_orani: true, komisyon_tutari: true, satici_net: true, odeme_durumu: true } },
        kalemler: { select: { varyant: { select: { beden: true, renk: true, urun: { select: { ad: true } } } } } },
      },
      orderBy: { siparis_id: 'desc' },
    }),
    db.iadeTalebi.findMany({
      where: { siparis: { satici_id: uyeId }, iade_durumu: 'URUN_YOLDA' },
      include: { kalem: { include: { varyant: { include: { urun: { select: { ad: true } } } } } } },
    }),
    parametre('SATICI_KARGO_IS_GUNU'),
    resmiTatiller(),
    parametre('SATICI_KOD_GUN'),
    parametre('FIYAT_DEGISIM_SAAT'),
  ]);

  const toplam = (durum: string) =>
    satislar.filter((s) => s.odeme?.odeme_durumu === durum).reduce((t, s) => t + (s.odeme?.satici_net?.toNumber() ?? 0), 0);

  res.json({
    ozet: {
      aktif_ilan: ilanlar.length,
      tamamlanan_satis: satislar.filter((s) => s.siparis_durumu === 'TAMAMLANDI').length,
      emanetteki: toplam('EMANETTE'),
      // FR-47 aktarımı ertelendiği için serbest hakedişler "bekleyen" olarak görünür.
      bekleyen_hakedis: toplam('SERBEST'),
      odenen_hakedis: toplam('HAKEDIS_ODENDI'),
      uyari_sayisi: req.kullanici!.uyari_sayisi,
    },
    ilanlar: await Promise.all(ilanlar.map(async (i) => ({
      ilan_id: i.ilan_id,
      ad: i.birim.varyant.urun.ad,
      beden: i.birim.varyant.beden,
      renk: i.birim.varyant.renk,
      durum: DURUM_TANIMLARI[i.durum_derecesi].ad,
      fiyat: i.fiyat,
      min_fiyat: i.min_fiyat,
      max_fiyat: i.max_fiyat,
      net: (await komisyonHesapla(i.fiyat)).net,
      ilan_durumu: i.ilan_durumu,
      fiyat_degisebilir: i.son_fiyat_degisikligi ? ekle(i.son_fiyat_degisikligi, fiyatSaat * SAAT) : null,
    }))),
    satislar: satislar.map((s) => ({
      siparis_id: s.siparis_id,
      siparis_durumu: s.siparis_durumu,
      ad: s.kalemler[0].varyant.urun.ad,
      beden: s.kalemler[0].varyant.beden,
      renk: s.kalemler[0].varyant.renk,
      alici: gizliAd(s.alici),
      // Adres yalnızca gönderim için, kargoya verilene kadar gösterilir (NFR-12).
      teslimat_adresi: s.siparis_durumu === 'ODENDI' ? s.teslimat_adresi : null,
      kargo_takip_no: s.kargo_takip_no,
      son_kargo_tarihi: s.siparis_durumu === 'ODENDI' ? isGunuSonu(s.odeme_tarihi!, isGunu, tatiller) : null,
      odeme: s.odeme,
    })),
    iadeler: iadeler.map((i) => ({
      iade_id: i.iade_id,
      siparis_id: i.siparis_id,
      ad: i.kalem.varyant.urun.ad,
      iade_kargo_takip_no: i.iade_kargo_takip_no,
      urun_teslim_tarihi: i.urun_teslim_tarihi,
      son_kod_tarihi: i.urun_teslim_tarihi ? ekle(i.urun_teslim_tarihi, kodGun * GUN) : null,
    })),
  });
});

// --- Kargo (FR-33) ---

saticiYollari.post('/siparisler/:id/kargo', async (req, res) => {
  const id = idOku(req);
  const { takip_no } = dogrula(z.object({ takip_no: takipNoSemasi }), req.body);
  const isGunu = await parametre('SATICI_KARGO_IS_GUNU');
  const tatiller = await resmiTatiller();
  const aliciId = await islemBaslat(async (tx) => {
    await kilitle(tx, 'siparis', id);
    const s = await tx.siparis.findUnique({ where: { siparis_id: id }, include: { kalemler: true } });
    if (!s || s.siparis_tipi !== 'IKINCI_EL') throw bulunamadi('Sipariş bulunamadı.');
    kendiKaydi(req, s.satici_id);
    if (s.siparis_durumu !== 'ODENDI') throw cakisma('Bu sipariş için kargo bilgisi girilemez.');
    if (isGunuSonu(s.odeme_tarihi!, isGunu, tatiller) < new Date()) {
      throw cakisma('Kargoya verme süresi doldu; sipariş iptal edilecek.', 'SURE_DOLDU');
    }
    await takipNoBosMu(tx, takip_no);
    await tx.siparis.update({
      where: { siparis_id: id },
      data: { siparis_durumu: 'KARGODA', kargo_takip_no: takip_no, kargo_tarihi: new Date() },
    });
    await tx.urunBirimi.update({ where: { birim_id: s.kalemler[0].birim_id! }, data: { birim_durumu: 'SEVKIYATTA' } });
    return s.alici_id;
  });
  await bildir(aliciId, `Siparişiniz kargoda (#${id})`, `Satıcı ürünü kargoya verdi. Takip numarası: ${takip_no}`);
  res.json({ mesaj: 'Kargo bilgisi kaydedildi.' });
});

// --- Geri dönen ürün (BR-14, BR-16) ---

saticiYollari.post('/iadeler/:id/kod', async (req, res) => {
  const id = idOku(req);
  const { etiket_kodu } = dogrula(
    z.object({
      etiket_kodu: z.string('Etiket kodunu girin.').transform(kodDuzenle)
        .refine(kodBicimiUygun, 'Etiket kodu 12 harf veya rakamdan oluşmalıdır.'),
    }),
    req.body,
  );
  const on = await db.iadeTalebi.findUnique({ where: { iade_id: id }, include: { siparis: true } });
  if (!on) throw bulunamadi('İade kaydı bulunamadı.');
  kendiKaydi(req, on.siparis.satici_id);
  const sonuc = await islemBaslat(async (tx) => {
    await kilitle(tx, 'siparis', on.siparis_id);
    const iade = await tx.iadeTalebi.findUniqueOrThrow({ where: { iade_id: id }, include: { kalem: { include: { birim: true } } } });
    if (iade.iade_durumu !== 'URUN_YOLDA') throw cakisma('Bu iade için kod girişi beklenmiyor.');
    if (!iade.urun_teslim_tarihi) throw cakisma('Ürün henüz size teslim edilmedi.');
    if (!gizliEsit(iade.kalem.birim!.etiket_kodu, etiket_kodu)) {
      // BR-16: alıcı farklı bir ürün göndermiş olabilir; yönetici inceler.
      await tx.iadeTalebi.update({ where: { iade_id: id }, data: { iade_durumu: 'ADMIN_INCELEMESINDE', satici_kod_onayi: false } });
      return null;
    }
    return aliciHakliIadesiniTamamla(tx, id, true);
  });
  if (!sonuc) throw gecersiz('Kod, gönderdiğiniz ürünün koduyla eşleşmedi. Kayıt yönetici incelemesine iletildi.', 'KOD_ESLESMEDI');
  await odemeServisi.iadeEt(sonuc.ref, sonuc.iadeTutari);
  await bildir(sonuc.siparis.alici_id, `Ödemeniz iade edildi (#${sonuc.siparis.siparis_id})`, 'Satıcı ürünü teslim aldı ve ödemeniz iade edildi.');
  res.json({ mesaj: 'Kod doğrulandı. Parça gardırobunuza döndü ve ödeme alıcıya iade edildi.' });
});
