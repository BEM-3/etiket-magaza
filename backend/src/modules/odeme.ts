// PROJ-14, PROJ-15, PROJ-24 — FR-20–FR-24, BR-08, BR-13, BR-21, BR-22, BR-25–BR-30, NFR-15
import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { db, type Islem } from '../db.js';
import { dogrula, metin } from '../middleware/dogrula.js';
import { requireRole } from '../middleware/kimlik.js';
import { bildir } from '../services/eposta.js';
import { guncelFiyat, komisyonHesapla, magazaKargo } from '../services/fiyat.js';
import { gorselAdresi } from '../services/gorsel.js';
import { ApiHatasi, bulunamadi, cakisma, gecersiz, yetkisiz } from '../services/hata.js';
import { ilaniYayinaDondur, islemBaslat, kilitle, satilabilirStok } from '../services/islemler.js';
import { odemeServisi, type IkinciElOturumu, type MagazaOturumu } from '../services/odeme.js';
import { parametre, resmiTatiller } from '../services/parametre.js';
import { isGunuSonu } from '../services/zaman.js';

const MAGAZA_OTURUM_SANIYE = 30 * 60;

const adresSemasi = metin('Teslimat adresi', 15, 500);

// Sepette yalnızca varyant bulunur; ikinci el ilan eklenemez (BR-21).
const sepetSemasi = z.object({
  kalemler: z.array(z.object({
    varyant_id: z.number().int().positive(),
    adet: z.number().int('Adet tam sayı olmalıdır.').min(1, 'Adet en az 1 olmalıdır.'),
  })).min(1, 'Sepetiniz boş.').max(50, 'Sepette en fazla 50 farklı ürün olabilir.'),
});

type SepetKalemi = z.output<typeof sepetSemasi>['kalemler'][number];

const birlestir = (kalemler: SepetKalemi[]) => {
  const m = new Map<number, number>();
  for (const k of kalemler) m.set(k.varyant_id, (m.get(k.varyant_id) ?? 0) + k.adet);
  return [...m].map(([varyant_id, adet]) => ({ varyant_id, adet }));
};

/** Sepeti güncel fiyat, stok ve kurallarla birlikte değerlendirir. */
async function sepetiHazirla(girilen: SepetKalemi[]) {
  const kalemler = birlestir(girilen);
  const enFazla = await parametre('VARYANT_MAX_ADET');
  const varyantlar = await db.urunVaryant.findMany({
    where: { varyant_id: { in: kalemler.map((k) => k.varyant_id) } },
    include: { urun: { include: { gorseller: { orderBy: { sira: 'asc' }, take: 1 } } } },
  });
  const stok = await satilabilirStok(varyantlar.map((v) => v.varyant_id));
  const satirlar = kalemler.map((k) => {
    const v = varyantlar.find((x) => x.varyant_id === k.varyant_id);
    if (!v) {
      return { varyant_id: k.varyant_id, adet: k.adet, ad: 'Ürün bulunamadı', urun_id: null, beden: '', renk: '', gorsel: null, stok: 0, birim_fiyat: new Prisma.Decimal(0), sorun: 'Bu ürün artık yok.' };
    }
    const mevcut = v.urun.urun_durumu === 'SATISTA' ? stok.get(v.varyant_id)! : 0;
    let sorun: string | null = null;
    if (v.urun.urun_durumu !== 'SATISTA') sorun = 'Bu ürün artık satışta değil.';
    else if (k.adet > enFazla) sorun = `Aynı beden ve renkten en fazla ${enFazla} adet alabilirsiniz.`;
    else if (mevcut === 0) sorun = 'Bu beden ve renk tükendi.';
    else if (k.adet > mevcut) sorun = `Stokta yalnızca ${mevcut} adet kaldı.`;
    return {
      varyant_id: v.varyant_id,
      adet: k.adet,
      urun_id: v.urun_id,
      ad: v.urun.ad,
      beden: v.beden,
      renk: v.renk,
      gorsel: v.urun.gorseller[0] ? gorselAdresi(v.urun.gorseller[0].dosya_yolu) : null,
      stok: mevcut,
      birim_fiyat: guncelFiyat(v.urun),
      sorun,
    };
  });
  const tutar = satirlar.reduce((t, s) => t.add(s.birim_fiyat.mul(s.adet)), new Prisma.Decimal(0));
  const kargo = await magazaKargo(tutar);
  return { satirlar, tutar, kargo, toplam: tutar.add(kargo), ucretsiz_esik: await parametre('KARGO_UCRETSIZ_ESIK') };
}

export const odemeYollari = Router();

odemeYollari.post('/sepet-ozeti', async (req, res) => {
  res.json(await sepetiHazirla(dogrula(sepetSemasi, req.body).kalemler));
});

odemeYollari.use(requireRole('UYE'));

odemeYollari.post('/magaza', async (req, res) => {
  const v = dogrula(sepetSemasi.extend({ adres: adresSemasi }), req.body);
  const sepet = await sepetiHazirla(v.kalemler);
  const sorunlu = sepet.satirlar.find((s) => s.sorun);
  if (sorunlu) throw cakisma(`${sorunlu.ad}: ${sorunlu.sorun}`, 'SEPET_SORUNU');
  const oturum: MagazaOturumu = {
    tip: 'MAGAZA',
    alici_id: req.kullanici!.kullanici_id,
    adres: v.adres,
    kalemler: sepet.satirlar.map((s) => ({ varyant_id: s.varyant_id, adet: s.adet, birim_fiyat: s.birim_fiyat.toNumber() })),
    tutar: sepet.tutar.toNumber(),
    kargo: sepet.kargo.toNumber(),
  };
  res.status(201).json({ odeme_belirteci: odemeServisi.oturumAc(oturum, MAGAZA_OTURUM_SANIYE) });
});

const belirtecSemasi = z.object({ belirtec: z.string('Ödeme oturumu bulunamadı.').min(1, 'Ödeme oturumu bulunamadı.') });

function oturumBul(belirtec: string, kullaniciId: number) {
  const o = odemeServisi.oturumOku(belirtec);
  if (!o) throw new ApiHatasi(410, 'Ödeme süresi doldu veya oturum geçersiz. Tutar tahsil edilmedi.', 'ODEME_SURESI');
  if (o.oturum.alici_id !== kullaniciId) throw yetkisiz('Bu ödeme oturumu size ait değil.');
  return o;
}

/** Ödeme sayfasında gösterilecek özet. */
odemeYollari.post('/ozet', async (req, res) => {
  const { oturum } = oturumBul(dogrula(belirtecSemasi, req.body).belirtec, req.kullanici!.kullanici_id);
  if (oturum.tip === 'MAGAZA') {
    res.json({ tip: oturum.tip, tutar: oturum.tutar, kargo: oturum.kargo, adet: oturum.kalemler.reduce((t, k) => t + k.adet, 0) });
    return;
  }
  const ilan = await db.ilan.findUniqueOrThrow({
    where: { ilan_id: oturum.ilan_id },
    include: { birim: { include: { varyant: { include: { urun: true } } } }, gorseller: { orderBy: { sira: 'asc' }, take: 1 } },
  });
  const { varyant } = ilan.birim;
  res.json({
    tip: oturum.tip,
    ilan_id: ilan.ilan_id,
    ad: varyant.urun.ad,
    beden: varyant.beden,
    renk: varyant.renk,
    gorsel: ilan.gorseller[0] ? gorselAdresi(ilan.gorseller[0].dosya_yolu) : null,
    tutar: oturum.tutar,
    kargo: oturum.kargo,
    rezerve_bitis: oturum.rezerve_bitis,
  });
});

/** Aynı ödeme sonucu iki kez gelirse ikinci sipariş oluşmaz. */
async function refTekil(tx: Islem, ref: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${ref}))`;
  if (await tx.odeme.count({ where: { odeme_servis_ref: ref } })) throw cakisma('Bu ödeme daha önce işlendi.', 'TEKRAR');
}

async function magazaSiparisiOlustur(o: MagazaOturumu, ref: string) {
  return islemBaslat(async (tx) => {
    await refTekil(tx, ref);
    const idler = o.kalemler.map((k) => k.varyant_id).sort((a, b) => a - b);
    // Aynı varyant için eşzamanlı ödemeler sıraya girer; stok kontrolü güncel kalır (BR-27).
    for (const id of idler) await tx.$queryRaw`SELECT 1 FROM urun_varyant WHERE varyant_id = ${id} FOR UPDATE`;
    const stok = await satilabilirStok(idler, tx);
    const varyantlar = await tx.urunVaryant.findMany({ where: { varyant_id: { in: idler } }, include: { urun: true } });
    for (const k of o.kalemler) {
      const v = varyantlar.find((x) => x.varyant_id === k.varyant_id);
      if (!v || v.urun.urun_durumu !== 'SATISTA' || stok.get(k.varyant_id)! < k.adet) {
        throw cakisma(`${v?.urun.ad ?? 'Bir ürün'} ödeme sırasında tükendi. Ödemeniz iade edildi.`, 'STOK_TUKENDI');
      }
    }
    const simdi = new Date();
    return tx.siparis.create({
      data: {
        alici_id: o.alici_id,
        siparis_tipi: 'MAGAZA',
        teslimat_adresi: o.adres,
        odeme_tarihi: simdi,
        // Her adet ayrı kalemdir (BR-28).
        kalemler: {
          create: o.kalemler.flatMap((k) =>
            Array.from({ length: k.adet }, () => ({ varyant_id: k.varyant_id, birim_fiyat: k.birim_fiyat })),
          ),
        },
        odeme: { create: { tutar: o.tutar, kargo_ucreti: o.kargo, odeme_servis_ref: ref, odeme_tarihi: simdi } },
      },
    });
  });
}

async function ikinciElSiparisiOlustur(o: IkinciElOturumu, ref: string, adres: string) {
  return islemBaslat(async (tx) => {
    await refTekil(tx, ref);
    await kilitle(tx, 'ilan', o.ilan_id);
    const ilan = await tx.ilan.findUniqueOrThrow({ where: { ilan_id: o.ilan_id }, include: { birim: true } });
    const simdi = new Date();
    const benimRezervasyonum =
      ilan.ilan_durumu === 'REZERVE' && ilan.rezerve_bitis?.toISOString() === o.rezerve_bitis && ilan.rezerve_bitis > simdi;
    if (!benimRezervasyonum) {
      throw cakisma('Rezervasyon süresi dolduğu için satın alma tamamlanamadı. Ödemeniz iade edildi.', 'REZERVASYON_BITTI');
    }
    const { oran, komisyon, net } = await komisyonHesapla(ilan.fiyat, tx);
    const siparis = await tx.siparis.create({
      data: {
        alici_id: o.alici_id,
        satici_id: ilan.satici_id,
        siparis_tipi: 'IKINCI_EL',
        teslimat_adresi: adres,
        odeme_tarihi: simdi,
        kalemler: {
          create: { varyant_id: ilan.birim.varyant_id, ilan_id: ilan.ilan_id, birim_id: ilan.birim_id, birim_fiyat: ilan.fiyat },
        },
        odeme: {
          create: {
            tutar: ilan.fiyat,
            kargo_ucreti: o.kargo,
            komisyon_orani: oran,
            komisyon_tutari: komisyon,
            satici_net: net,
            odeme_servis_ref: ref,
            odeme_tarihi: simdi,
          },
        },
      },
    });
    await tx.ilan.update({ where: { ilan_id: ilan.ilan_id }, data: { ilan_durumu: 'SATILDI', rezerve_bitis: null } });
    return siparis;
  });
}

/** Rezervasyon hâlâ bu oturuma aitse ilanı bekletmeden yayına döndürür. */
async function rezervasyonuBirak(o: IkinciElOturumu) {
  await islemBaslat(async (tx) => {
    await kilitle(tx, 'ilan', o.ilan_id);
    const ilan = await tx.ilan.findUnique({ where: { ilan_id: o.ilan_id } });
    if (ilan?.ilan_durumu === 'REZERVE' && ilan.rezerve_bitis?.toISOString() === o.rezerve_bitis) {
      await ilaniYayinaDondur(tx, o.ilan_id);
    }
  });
}

/** Mock ödeme servisinin sonucu: başarılıysa sipariş oluşturulur, değilse rezervasyon bırakılır. */
odemeYollari.post('/sonuc', async (req, res) => {
  const v = dogrula(belirtecSemasi.extend({ basarili: z.boolean('Ödeme sonucu belirtilmedi.'), adres: z.string().optional() }), req.body);
  const { oturum, ref } = oturumBul(v.belirtec, req.kullanici!.kullanici_id);

  if (!v.basarili) {
    if (oturum.tip === 'IKINCI_EL') await rezervasyonuBirak(oturum);
    throw new ApiHatasi(402, 'Ödeme tamamlanamadı. Tutar tahsil edilmedi.', 'ODEME_BASARISIZ');
  }

  const adres = oturum.tip === 'IKINCI_EL' ? dogrula(adresSemasi, v.adres) : oturum.adres;
  let siparis;
  try {
    siparis = oturum.tip === 'MAGAZA'
      ? await magazaSiparisiOlustur(oturum, ref)
      : await ikinciElSiparisiOlustur(oturum, ref, adres);
  } catch (e) {
    // FR-22: tahsil edilen ödeme sipariş oluşmadıysa iade edilir. Tekrarlanan bildirimde iade yapılmaz.
    if (!(e instanceof ApiHatasi && e.kod === 'TEKRAR')) await odemeServisi.iadeEt(ref, oturum.tutar + oturum.kargo);
    throw e;
  }
  await bildir(siparis.alici_id, `Siparişiniz alındı (#${siparis.siparis_id})`, 'Ödemeniz emanete alındı. Siparişinizi Siparişlerim sayfasından izleyebilirsiniz.');
  if (siparis.satici_id) {
    const sonTarih = isGunuSonu(siparis.odeme_tarihi!, await parametre('SATICI_KARGO_IS_GUNU'), await resmiTatiller());
    await bildir(siparis.satici_id, `İlanınız satıldı (#${siparis.siparis_id})`, `Ürünü ${sonTarih.toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })} tarihine kadar kargoya verin.`);
  }
  res.status(201).json({ siparis_id: siparis.siparis_id });
});

/** FR-21, BR-22: ilanı süreli rezerve eder ve ödeme oturumu açar. */
export async function ilaniRezerveEt(ilanId: number, aliciId: number) {
  const dakika = await parametre('REZERVASYON_DAKIKA');
  return islemBaslat(async (tx) => {
    await kilitle(tx, 'ilan', ilanId);
    const ilan = await tx.ilan.findUnique({ where: { ilan_id: ilanId } });
    if (!ilan) throw bulunamadi('İlan bulunamadı.');
    if (ilan.satici_id === aliciId) throw yetkisiz('Kendi ilanınızı satın alamazsınız.', 'KENDI_ILANI');
    const simdi = new Date();
    const rezervasyonBitmis = ilan.ilan_durumu === 'REZERVE' && ilan.rezerve_bitis !== null && ilan.rezerve_bitis <= simdi;
    if (ilan.ilan_durumu !== 'YAYINDA' && !rezervasyonBitmis) {
      throw cakisma(
        ilan.ilan_durumu === 'REZERVE' ? 'Bu ilan şu anda başka bir ödeme için ayrılmış. Kısa süre sonra tekrar deneyin.' : 'Bu ilan satın alınamaz.',
        'ILAN_UYGUN_DEGIL',
      );
    }
    if (rezervasyonBitmis) {
      const satici = await tx.kullanici.findUniqueOrThrow({ where: { kullanici_id: ilan.satici_id }, select: { hesap_durumu: true } });
      if (satici.hesap_durumu !== 'AKTIF') throw gecersiz('Bu ilan satın alınamaz.', 'ILAN_UYGUN_DEGIL');
    }
    const bitis = new Date(simdi.getTime() + dakika * 60_000);
    await tx.ilan.update({ where: { ilan_id: ilanId }, data: { ilan_durumu: 'REZERVE', rezerve_bitis: bitis } });
    const oturum: IkinciElOturumu = {
      tip: 'IKINCI_EL',
      alici_id: aliciId,
      ilan_id: ilanId,
      rezerve_bitis: bitis.toISOString(),
      tutar: ilan.fiyat.toNumber(),
      kargo: await parametre('KARGO_UCRETI_IKINCI_EL', tx),
    };
    return { odeme_belirteci: odemeServisi.oturumAc(oturum, dakika * 60), rezerve_bitis: bitis };
  });
}
