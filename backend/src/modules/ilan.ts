// PROJ-19, PROJ-21–PROJ-24, PROJ-27 — FR-26–FR-32, FR-43, BR-03–BR-07, BR-19, BR-20, BR-30
import { Prisma, type Kullanici } from '@prisma/client';
import { Router, type Request } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { db, type Islem } from '../db.js';
import { dogrula, idOku, metin, para } from '../middleware/dogrula.js';
import { kendiKaydi, kimlikVarsa, requireRole } from '../middleware/kimlik.js';
import { ortam } from '../ortam.js';
import { DURUM_TANIMLARI, fiyatAraliklari, komisyonKademeleri, referansFiyat } from '../services/fiyat.js';
import { gorselAdresi, gorselAl, gorselleriDenetle, gorselleriKaydet, gorselleriSil } from '../services/gorsel.js';
import { gizliAd, kodBicimiUygun, kodDuzenle } from '../services/guvenlik.js';
import { ApiHatasi, bulunamadi, cakisma, gecersiz, yetkisiz } from '../services/hata.js';
import { islemBaslat, kilitle } from '../services/islemler.js';
import { parametre } from '../services/parametre.js';
import { ekle, GUN, SAAT } from '../services/zaman.js';
import { ilaniRezerveEt } from './odeme.js';

export const ilanYollari = Router();
export const gardiropYollari = Router();

/** Parçayı bu sahibe getiren sipariş kalemi: ödenen fiyat, teslim tarihi ve cayma bilgisi. */
async function edinmeKalemi(birimId: number, sahipId: number, istemci: Islem = db) {
  return istemci.siparisKalemi.findFirst({
    where: { birim_id: birimId, siparis: { alici_id: sahipId, siparis_durumu: { in: ['TESLIM_EDILDI', 'TAMAMLANDI'] } } },
    include: { siparis: true },
    orderBy: { siparis: { teslim_tarihi: 'desc' } },
  });
}

type Edinme = NonNullable<Awaited<ReturnType<typeof edinmeKalemi>>>;

/** BR-05: cayma süresinin bittiği an; feragat edilmişse veya ikinci elden alındıysa null. */
function caymaBitisi(k: Edinme, caymaGun: number, simdi = new Date()): Date | null {
  if (k.siparis.siparis_tipi !== 'MAGAZA' || k.cayma_feragat_tarihi || !k.siparis.teslim_tarihi) return null;
  const bitis = ekle(k.siparis.teslim_tarihi, caymaGun * GUN);
  return bitis > simdi ? bitis : null;
}

// --- Gardırobum (FR-26, NFR-24) ---

gardiropYollari.get('/', requireRole('UYE'), async (req, res) => {
  const sahipId = req.kullanici!.kullanici_id;
  const caymaGun = await parametre('CAYMA_GUN');
  // etiket_kodu bilinçli olarak seçilmez.
  const birimler = await db.urunBirimi.findMany({
    where: { sahip_id: sahipId },
    select: {
      birim_id: true,
      birim_durumu: true,
      varyant: {
        select: {
          beden: true,
          renk: true,
          urun: { select: { ad: true, gorseller: { orderBy: { sira: 'asc' }, take: 1, select: { dosya_yolu: true } } } },
        },
      },
      ilanlar: { where: { ilan_durumu: { in: ['YAYINDA', 'REZERVE', 'SATILDI'] } }, select: { ilan_id: true, ilan_durumu: true }, orderBy: { ilan_id: 'desc' }, take: 1 },
    },
    orderBy: { birim_id: 'desc' },
  });
  res.json(await Promise.all(birimler.map(async (b) => {
    const k = await edinmeKalemi(b.birim_id, sahipId);
    return {
      birim_id: b.birim_id,
      birim_durumu: b.birim_durumu,
      ad: b.varyant.urun.ad,
      beden: b.varyant.beden,
      renk: b.varyant.renk,
      gorsel: b.varyant.urun.gorseller[0] ? gorselAdresi(b.varyant.urun.gorseller[0].dosya_yolu) : null,
      alis_fiyati: k?.birim_fiyat ?? null,
      teslim_tarihi: k?.siparis.teslim_tarihi ?? null,
      kaynak: k?.siparis.siparis_tipi ?? null,
      cayma_bitis: k ? caymaBitisi(k, caymaGun) : null,
      ilan_id: b.birim_durumu === 'ILANDA' ? (b.ilanlar[0]?.ilan_id ?? null) : null,
    };
  })));
});

// --- Kod doğrulama (FR-27, FR-28, BR-03–BR-06, NFR-23) ---

// Kayıtsız kod da başkasının kodu da aynı mesajı verir (NFR-23).
const KOD_HATASI = 'Bu kod başka bir hesaba kayıtlı veya geçersiz.';

function saticiProfiliGerekli(k: Kullanici) {
  if (!k.iban_sifreli || !k.tc_sifreli) {
    throw yetkisiz('İlan vermeden önce IBAN ve TC kimlik numaranızı satıcı profilinize ekleyin.', 'PROFIL_EKSIK');
  }
}

function ilanKilidi(bitis: Date) {
  const saat = Math.max(1, Math.ceil((bitis.getTime() - Date.now()) / SAAT));
  return new ApiHatasi(423, `Çok sayıda hatalı kod girildiği için ilan verme özelliğiniz kilitlendi. ${saat} saat sonra tekrar deneyin.`, 'ILAN_KILITLI');
}

/** BR-06: hatalı denemeyi sayar. Dönen değer kilidin bitişidir (kilitlenmediyse null). */
async function hataliKodSay(tx: Islem, k: Kullanici): Promise<Date | null> {
  const [limit, pencere, kilit] = await Promise.all([
    parametre('KOD_HATA_LIMITI', tx), parametre('KOD_HATA_SAAT', tx), parametre('ILAN_KILIT_SAAT', tx),
  ]);
  const simdi = new Date();
  const pencerede = k.kod_hata_baslangic !== null && ekle(k.kod_hata_baslangic, pencere * SAAT) > simdi;
  const sayi = (pencerede ? k.kod_hata_sayisi : 0) + 1;
  const bitis = sayi >= limit ? ekle(simdi, kilit * SAAT) : null;
  await tx.kullanici.update({
    where: { kullanici_id: k.kullanici_id },
    data: {
      kod_hata_sayisi: bitis ? 0 : sayi,
      kod_hata_baslangic: bitis ? null : pencerede ? k.kod_hata_baslangic : simdi,
      ilan_kilit_bitis: bitis,
    },
  });
  return bitis;
}

const birimDahil = {
  varyant: { include: { urun: { include: { kategori: true, gorseller: { orderBy: { sira: 'asc' } } } } } },
} satisfies Prisma.UrunBirimiInclude;

type DogrulamaBelirteci = { birim_id: number; feragat: boolean };

ilanYollari.post('/kod-dogrula', requireRole('UYE'), async (req, res) => {
  const v = dogrula(
    z.object({
      etiket_kodu: z.string('Etiket kodunu girin.').transform(kodDuzenle)
        .refine(kodBicimiUygun, 'Etiket kodu 12 harf veya rakamdan oluşmalıdır.'),
      feragat: z.boolean().default(false),
    }),
    req.body,
  );
  const uyeId = req.kullanici!.kullanici_id;
  saticiProfiliGerekli(req.kullanici!);

  // Hatalı deneme sayacı, istek hatayla bitse de kaydedilmelidir; bu yüzden hata transaction dışında fırlatılır.
  const sonuc = await islemBaslat(async (tx) => {
    await kilitle(tx, 'kullanici', uyeId);
    const k = await tx.kullanici.findUniqueOrThrow({ where: { kullanici_id: uyeId } });
    if (k.ilan_kilit_bitis && k.ilan_kilit_bitis > new Date()) return { hata: ilanKilidi(k.ilan_kilit_bitis) };
    // BR-03, BR-04: kod kayıtlı ve parça bu üyenin olmalıdır.
    const birim = await tx.urunBirimi.findUnique({ where: { etiket_kodu: v.etiket_kodu }, include: birimDahil });
    if (!birim || birim.sahip_id !== uyeId) {
      const kilit = await hataliKodSay(tx, k);
      return { hata: kilit ? ilanKilidi(kilit) : gecersiz(KOD_HATASI, 'KOD_HATALI') };
    }
    return { birim };
  });
  if (sonuc.hata) throw sonuc.hata;
  const birim = sonuc.birim!;

  // BR-04: parça "müşteride" olmalıdır.
  if (birim.birim_durumu === 'ILANDA') throw cakisma('Bu parça zaten ikinci el ilanında.', 'ZATEN_ILANDA');
  if (birim.birim_durumu === 'SEVKIYATTA') throw cakisma('Bu parça teslimatı tamamlanmamış bir siparişte olduğu için ilana konulamaz.');
  if (birim.birim_durumu !== 'MUSTERIDE') throw cakisma('Bu parça iade sürecinde olduğu için ilana konulamaz.');

  const kalem = await edinmeKalemi(birim.birim_id, uyeId);
  if (!kalem) throw cakisma('Bu parçanın satın alma kaydı bulunamadı.');

  // BR-05: cayma süresi veya feragat.
  const bitis = caymaBitisi(kalem, await parametre('CAYMA_GUN'));
  if (bitis && !v.feragat) {
    const gun = Math.ceil((bitis.getTime() - Date.now()) / GUN);
    throw cakisma(
      `Bu parçanın iade süresi ${gun} gün sonra doluyor. Beklemeden ilan vermek için iade hakkından feragat ettiğinizi onaylayın.`,
      'FERAGAT_GEREKLI',
      { cayma_bitis: bitis },
    );
  }

  const { urun } = birim.varyant;
  const referans = referansFiyat(kalem.birim_fiyat, urun);
  const araliklar = await fiyatAraliklari(referans);
  if (!araliklar.some((a) => a.uygun)) {
    throw cakisma('Bu parçanın izin verilen en yüksek fiyatı ilan alt sınırının altında kaldığı için ikinci ele konulamaz.', 'FIYAT_DUSUK');
  }
  const icerik: DogrulamaBelirteci = { birim_id: birim.birim_id, feragat: bitis !== null };
  res.json({
    dogrulama_belirteci: jwt.sign(icerik, ortam.JWT_GIZLI, { subject: String(uyeId), audience: 'ilan', expiresIn: '30m' }),
    urun: {
      ad: urun.ad,
      kategori: urun.kategori.ad,
      beden: birim.varyant.beden,
      renk: birim.varyant.renk,
      gorsel: urun.gorseller[0] ? gorselAdresi(urun.gorseller[0].dosya_yolu) : null,
    },
    odenen_fiyat: kalem.birim_fiyat,
    katalog_fiyati: urun.katalog_fiyati,
    referans_fiyat: referans,
    araliklar: araliklar.map((a) => ({ ...a, ...DURUM_TANIMLARI[a.durum] })),
    komisyon_kademeleri: await komisyonKademeleri(),
  });
});

// --- İlan oluşturma (FR-29–FR-31, BR-07, BR-19) ---

const ilanSemasi = z.object({
  dogrulama_belirteci: z.string('Önce etiket kodunu doğrulayın.'),
  durum_derecesi: z.enum(['ETIKETLI_YENI', 'COK_IYI', 'IYI', 'KULLANILMIS'], 'Ürünün durumunu seçin.'),
  fiyat: para('Fiyat'),
  aciklama: metin('Açıklama', 1, 500),
});

const tl = (n: Prisma.Decimal) => `${n.toNumber().toLocaleString('tr-TR', { maximumFractionDigits: 2 })} TL`;

ilanYollari.post('/', requireRole('UYE'), gorselAl(8), async (req, res) => {
  const v = dogrula(ilanSemasi, req.body);
  const uyeId = req.kullanici!.kullanici_id;
  saticiProfiliGerekli(req.kullanici!);
  let b: DogrulamaBelirteci;
  try {
    b = jwt.verify(v.dogrulama_belirteci, ortam.JWT_GIZLI, { audience: 'ilan', subject: String(uyeId) }) as unknown as DogrulamaBelirteci;
  } catch {
    throw gecersiz('Kod doğrulamasının süresi doldu. Etiket kodunu yeniden girin.', 'DOGRULAMA_BITTI');
  }
  const dosyalar = gorselleriDenetle(req.files as Express.Multer.File[], 3, 8);
  const yollar = await gorselleriKaydet(dosyalar);
  try {
    const ilan = await islemBaslat(async (tx) => {
      // Aynı anda askıya alınan hesabın ilanı yayında kalmasın (BR-17).
      await kilitle(tx, 'kullanici', uyeId);
      const uye = await tx.kullanici.findUniqueOrThrow({ where: { kullanici_id: uyeId } });
      if (uye.hesap_durumu !== 'AKTIF') throw yetkisiz('Hesabınız askıda olduğu için ilan veremezsiniz.', 'ASKIDA');
      await kilitle(tx, 'urun_birimi', b.birim_id);
      const birim = await tx.urunBirimi.findUniqueOrThrow({ where: { birim_id: b.birim_id }, include: { varyant: { include: { urun: true } } } });
      if (birim.sahip_id !== uyeId || birim.birim_durumu !== 'MUSTERIDE') throw cakisma('Bu parça artık ilana konulamaz.');
      const kalem = await edinmeKalemi(birim.birim_id, uyeId, tx);
      if (!kalem) throw cakisma('Bu parçanın satın alma kaydı bulunamadı.');
      const bitis = caymaBitisi(kalem, await parametre('CAYMA_GUN', tx));
      if (bitis && !b.feragat) throw cakisma('Bu parçanın iade süresi henüz dolmadı.', 'FERAGAT_GEREKLI');
      const referans = referansFiyat(kalem.birim_fiyat, birim.varyant.urun);
      const aralik = (await fiyatAraliklari(referans, tx)).find((a) => a.durum === v.durum_derecesi)!;
      if (!aralik.uygun) throw gecersiz('Bu durumdaki ürünün üst fiyat sınırı çok düşük olduğu için ilan verilemez.', 'FIYAT_DUSUK');
      if (aralik.min.gt(v.fiyat) || aralik.max.lt(v.fiyat)) {
        throw gecersiz(`Fiyat ${tl(aralik.min)} ile ${tl(aralik.max)} arasında olmalıdır.`, 'FIYAT_ARALIGI', { min: aralik.min, max: aralik.max });
      }
      if (bitis) await tx.siparisKalemi.update({ where: { kalem_id: kalem.kalem_id }, data: { cayma_feragat_tarihi: new Date() } });
      await tx.urunBirimi.update({ where: { birim_id: birim.birim_id }, data: { birim_durumu: 'ILANDA' } });
      return tx.ilan.create({
        data: {
          birim_id: birim.birim_id,
          satici_id: uyeId,
          durum_derecesi: v.durum_derecesi,
          aciklama: v.aciklama,
          referans_fiyat: referans,
          min_fiyat: aralik.min,
          max_fiyat: aralik.max,
          fiyat: v.fiyat,
          gorseller: { create: yollar.map((dosya_yolu, sira) => ({ dosya_yolu, sira })) },
        },
      });
    });
    res.status(201).json({ ilan_id: ilan.ilan_id });
  } catch (e) {
    await gorselleriSil(yollar);
    throw e;
  }
});

// --- İlan detayı (FR-32, NFR-12, BR-30) ---

ilanYollari.get('/:id', kimlikVarsa, async (req, res) => {
  const i = await db.ilan.findUnique({
    where: { ilan_id: idOku(req) },
    include: {
      satici: { select: { kullanici_id: true, ad: true, soyad: true } },
      gorseller: { orderBy: { sira: 'asc' } },
      birim: { select: { varyant: { include: { urun: { include: { kategori: true } } } } } },
    },
  });
  const sahibi = i !== null && req.kullanici?.kullanici_id === i.satici_id;
  if (!i || (!sahibi && i.ilan_durumu === 'KALDIRILDI')) throw bulunamadi('Bu ilan yayında değil.');
  const { varyant } = i.birim;
  const satis = await db.siparis.count({ where: { satici_id: i.satici_id, siparis_durumu: 'TAMAMLANDI' } });
  res.json({
    ilan_id: i.ilan_id,
    ad: varyant.urun.ad,
    urun_id: varyant.urun.urun_durumu === 'SATISTA' ? varyant.urun.urun_id : null,
    kategori: varyant.urun.kategori.ad,
    kumas: varyant.urun.kumas,
    beden: varyant.beden,
    renk: varyant.renk,
    fiyat: i.fiyat,
    katalog_fiyati: varyant.urun.katalog_fiyati,
    durum: DURUM_TANIMLARI[i.durum_derecesi],
    aciklama: i.aciklama,
    ilan_durumu: i.ilan_durumu,
    gorseller: i.gorseller.map((g) => gorselAdresi(g.dosya_yolu)),
    satici: gizliAd(i.satici),
    satici_satis_sayisi: satis,
    sahibi_mi: sahibi,
    kargo_ucreti: await parametre('KARGO_UCRETI_IKINCI_EL'),
    rezervasyon_dakika: await parametre('REZERVASYON_DAKIKA'),
  });
});

ilanYollari.post('/:id/satin-al', requireRole('UYE'), async (req, res) => {
  res.status(201).json(await ilaniRezerveEt(idOku(req), req.kullanici!.kullanici_id));
});

// --- İlan yönetimi (FR-43, BR-20) ---

async function kendiIlaniIleIslem(ilanId: number, req: Request, is: (tx: Islem, ilan: Prisma.IlanGetPayload<object>) => Promise<void>) {
  await islemBaslat(async (tx) => {
    await kilitle(tx, 'ilan', ilanId);
    const ilan = await tx.ilan.findUnique({ where: { ilan_id: ilanId } });
    if (!ilan) throw bulunamadi('İlan bulunamadı.');
    kendiKaydi(req, ilan.satici_id, 'Yalnızca kendi ilanınızı düzenleyebilirsiniz.');
    if (ilan.ilan_durumu === 'REZERVE') throw cakisma('İlan ödeme aşamasında olduğu için işlem yapılamaz.', 'REZERVE');
    if (ilan.ilan_durumu !== 'YAYINDA') throw cakisma('Yalnızca yayındaki ilanlarda işlem yapılabilir.');
    await is(tx, ilan);
  });
}

ilanYollari.patch('/:id/fiyat', requireRole('UYE'), async (req, res) => {
  const { fiyat } = dogrula(z.object({ fiyat: para('Fiyat') }), req.body);
  await kendiIlaniIleIslem(idOku(req), req, async (tx, ilan) => {
    const saat = await parametre('FIYAT_DEGISIM_SAAT', tx);
    if (ilan.son_fiyat_degisikligi) {
      const uygun = ekle(ilan.son_fiyat_degisikligi, saat * SAAT);
      if (uygun > new Date()) {
        const kalan = Math.ceil((uygun.getTime() - Date.now()) / SAAT);
        throw cakisma(`İlan fiyatı ${saat} saatte bir değiştirilebilir. ${kalan} saat sonra tekrar deneyin.`, 'FIYAT_SIKLIK');
      }
    }
    // Aralık, ilanın verildiği andaki anlık görüntüdür (SRS Bölüm 7).
    if (ilan.min_fiyat.gt(fiyat) || ilan.max_fiyat.lt(fiyat)) {
      throw gecersiz(`Fiyat ${tl(ilan.min_fiyat)} ile ${tl(ilan.max_fiyat)} arasında olmalıdır.`, 'FIYAT_ARALIGI');
    }
    if (ilan.fiyat.eq(fiyat)) throw gecersiz('Yeni fiyat mevcut fiyatla aynı.');
    await tx.ilan.update({ where: { ilan_id: ilan.ilan_id }, data: { fiyat, son_fiyat_degisikligi: new Date() } });
  });
  res.json({ mesaj: 'İlan fiyatı güncellendi.' });
});

ilanYollari.post('/:id/kaldir', requireRole('UYE'), async (req, res) => {
  await kendiIlaniIleIslem(idOku(req), req, async (tx, ilan) => {
    await tx.ilan.update({ where: { ilan_id: ilan.ilan_id }, data: { ilan_durumu: 'KALDIRILDI' } });
    await tx.urunBirimi.update({ where: { birim_id: ilan.birim_id }, data: { birim_durumu: 'MUSTERIDE' } });
  });
  res.json({ mesaj: 'İlan yayından kaldırıldı.' });
});
