// PROJ-04 — Demo verisi. Tüm kişiler, şifreler, IBAN ve TC değerleri sahtedir; yalnızca yerel demo içindir.
// Eksik sistem parametreleri her çalıştırmada eklenir; demo verisi yalnızca boş veritabanına yazılır.
import { Prisma, type DurumDerecesi, type Rol } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { db } from '../src/db.js';
import { parcaUret } from '../src/modules/depo.js';
import { BCRYPT_COST } from '../src/modules/kimlik.js';
import { GENEL_KLASOR, OZEL_KLASOR } from '../src/ortam.js';
import { fiyatAraliklari, komisyonHesapla } from '../src/services/fiyat.js';
import { sifrele } from '../src/services/guvenlik.js';
import { PARAMETRELER } from '../src/services/parametre.js';
import { DAKIKA, ekle, GUN, SAAT } from '../src/services/zaman.js';
import { giysiCiz, type Sekil } from './seed-gorsel.js';

const DEMO_SIFRE = 'Demo1234';
const simdi = new Date();
const once = (gun: number, saat = 0) => ekle(simdi, -gun * GUN - saat * SAAT);

for (const [kod, p] of Object.entries(PARAMETRELER)) {
  await db.sistemParametresi.upsert({ where: { kod }, update: {}, create: { kod, deger: p.deger, aciklama: p.aciklama } });
}

if (await db.kullanici.count()) {
  console.log('Veritabanında kayıt var; yalnızca eksik parametreler tamamlandı.');
  await db.$disconnect();
  process.exit(0);
}

// --- Kullanıcılar ---

const sifre_hash = await bcrypt.hash(DEMO_SIFRE, BCRYPT_COST);

// Kontrol basamakları geçerli ama kurgusal değerler.
const ibanYap = (govde: string) => `TR${String(98n - (BigInt(`${govde}292700`) % 97n)).padStart(2, '0')}${govde}`;
const tcYap = (dokuz: string) => {
  const h = [...dokuz].map(Number);
  const on = ((((h[0] + h[2] + h[4] + h[6] + h[8]) * 7 - (h[1] + h[3] + h[5] + h[7])) % 10) + 10) % 10;
  return `${dokuz}${on}${(h.reduce((a, b) => a + b, 0) + on) % 10}`;
};

let telefonNo = 5550000000;
const kisi = (ad: string, soyad: string, eposta: string, rol: Rol = 'UYE', satici = false) =>
  db.kullanici.create({
    data: {
      ad, soyad, eposta: `${eposta}@etiket.local`, telefon: `+90${telefonNo++}`, sifre_hash, rol,
      eposta_dogrulandi: true,
      kvkk_onay_tarihi: rol === 'UYE' ? once(200) : null,
      kayit_tarihi: once(200),
      ...(satici
        ? { iban_sifreli: sifrele(ibanYap(`0009900000000000${telefonNo}`.slice(-22).padStart(22, '0'))), tc_sifreli: sifrele(tcYap(`1000000${telefonNo % 100}`.padEnd(9, '0'))) }
        : {}),
    },
  });

await kisi('Ayşe', 'Yönetici', 'admin', 'ADMIN');
await kisi('Kerem', 'Katalog', 'katalog', 'KATALOG');
await kisi('Deniz', 'Depo', 'depo', 'DEPO');
const elif = await kisi('Elif', 'Sarı', 'elif', 'UYE', true);
const mert = await kisi('Mert', 'Aydın', 'mert');
const zeynep = await kisi('Zeynep', 'Kaya', 'zeynep', 'UYE', true);

// --- Kategoriler (3 seviye) ---

const agac: Record<string, Record<string, string[]>> = {
  Kadın: { 'Dış Giyim': ['Trençkot', 'Mont'], 'Üst Giyim': ['Gömlek', 'Kazak'], 'Elbise & Etek': ['Elbise', 'Etek'] },
  Erkek: { 'Dış Giyim': ['Ceket', 'Mont'], 'Üst Giyim': ['Tişört', 'Kazak'], 'Alt Giyim': ['Pantolon'] },
};
const kategori = new Map<string, number>();
for (const [k1, altlar] of Object.entries(agac)) {
  const a = await db.kategori.create({ data: { ad: k1 } });
  for (const [k2, yapraklar] of Object.entries(altlar)) {
    const b = await db.kategori.create({ data: { ad: k2, ust_kategori_id: a.kategori_id } });
    for (const k3 of yapraklar) {
      const c = await db.kategori.create({ data: { ad: k3, ust_kategori_id: b.kategori_id } });
      kategori.set(`${k1}/${k3}`, c.kategori_id);
    }
  }
}

// --- Ürünler ---

const RENKLER: Record<string, string> = {
  Siyah: '#23272b', Krem: '#e6dcc8', Lacivert: '#24365a', Haki: '#6b6f4c', Bordo: '#6d2334', Gri: '#8d9296',
  Beyaz: '#f3f3ef', Camel: '#b58a5a', Yeşil: '#2f6b4f', Mavi: '#5b86b5',
};

await mkdir(GENEL_KLASOR, { recursive: true });
await mkdir(OZEL_KLASOR, { recursive: true });

async function cizVeKaydet(sekil: Sekil, renk: string, ton: number, ozel = false): Promise<string> {
  const ad = `${randomUUID()}.png`;
  await writeFile(path.join(ozel ? OZEL_KLASOR : GENEL_KLASOR, ad), giysiCiz(sekil, RENKLER[renk] ?? '#8d9296', ton));
  return `${ozel ? 'ozel' : 'genel'}/${ad}`;
}

type UrunTanimi = { ad: string; kat: string; sekil: Sekil; fiyat: number; kumas: string; renkler: string[]; bedenler: string[]; aciklama: string; stok: number; durum?: 'TASLAK' | 'KALDIRILDI'; indirim?: number };

const TANIMLAR: UrunTanimi[] = [
  { ad: 'Klasik Trençkot', kat: 'Kadın/Trençkot', sekil: 'trenckot', fiyat: 3000, kumas: '%65 pamuk, %35 polyester', renkler: ['Siyah', 'Camel'], bedenler: ['S', 'M', 'L'], stok: 4, aciklama: 'Kuşaklı, diz boyu klasik trençkot. Su itici dış yüzey, astarlı iç.' },
  { ad: 'Kapüşonlu Şişme Mont', kat: 'Kadın/Mont', sekil: 'mont', fiyat: 4200, kumas: 'Dış: polyamid, dolgu: geri dönüştürülmüş polyester', renkler: ['Lacivert', 'Yeşil'], bedenler: ['S', 'M', 'L'], stok: 3, aciklama: 'Hafif dolgulu, rüzgâr geçirmeyen kışlık mont. Kapüşonu çıkarılabilir.' },
  { ad: 'Keten Gömlek', kat: 'Kadın/Gömlek', sekil: 'gomlek', fiyat: 950, kumas: '%100 keten', renkler: ['Beyaz', 'Mavi'], bedenler: ['S', 'M', 'L'], stok: 6, aciklama: 'Rahat kesim, yıkandıkça yumuşayan keten gömlek.', indirim: 790 },
  { ad: 'Yün Karışımlı Kazak', kat: 'Kadın/Kazak', sekil: 'kazak', fiyat: 1200, kumas: '%50 yün, %50 akrilik', renkler: ['Krem', 'Bordo'], bedenler: ['S', 'M', 'L'], stok: 5, aciklama: 'Bisiklet yaka, orta kalınlıkta örgü kazak.' },
  { ad: 'Kuşaklı Midi Elbise', kat: 'Kadın/Elbise', sekil: 'elbise', fiyat: 1450, kumas: '%100 viskon', renkler: ['Yeşil', 'Siyah'], bedenler: ['S', 'M', 'L'], stok: 3, aciklama: 'Beli kuşaklı, dökümlü midi elbise. Günlük ve davet kullanımına uygun.' },
  { ad: 'Pileli Etek', kat: 'Kadın/Etek', sekil: 'etek', fiyat: 890, kumas: '%100 polyester', renkler: ['Gri', 'Lacivert'], bedenler: ['S', 'M'], stok: 2, aciklama: 'Beli lastikli, kalıcı pileli midi etek.' },
  { ad: 'Yün Blazer Ceket', kat: 'Erkek/Ceket', sekil: 'ceket', fiyat: 3600, kumas: '%70 yün, %30 polyester', renkler: ['Gri', 'Lacivert'], bedenler: ['M', 'L', 'XL'], stok: 3, aciklama: 'Yarı astarlı, iki düğmeli dar kesim blazer.' },
  { ad: 'Basic Tişört', kat: 'Erkek/Tişört', sekil: 'tisort', fiyat: 390, kumas: '%100 organik pamuk', renkler: ['Beyaz', 'Siyah', 'Haki'], bedenler: ['S', 'M', 'L', 'XL'], stok: 8, aciklama: 'Kalın dokulu organik pamuktan regular kesim tişört.' },
  { ad: 'Balıkçı Yaka Kazak', kat: 'Erkek/Kazak', sekil: 'kazak', fiyat: 1350, kumas: '%100 merinos yünü', renkler: ['Siyah', 'Haki'], bedenler: ['M', 'L', 'XL'], stok: 1, aciklama: 'İnce merinos yününden, sıcak tutan balıkçı yaka kazak.' },
  { ad: 'Chino Pantolon', kat: 'Erkek/Pantolon', sekil: 'pantolon', fiyat: 1100, kumas: '%98 pamuk, %2 elastan', renkler: ['Camel', 'Lacivert'], bedenler: ['M', 'L', 'XL'], stok: 4, aciklama: 'Esnek kumaşlı, dar paça chino pantolon.' },
  { ad: 'Çizgili Yazlık Gömlek', kat: 'Kadın/Gömlek', sekil: 'gomlek', fiyat: 780, kumas: '%100 pamuk', renkler: ['Mavi'], bedenler: ['S', 'M'], stok: 0, durum: 'KALDIRILDI', aciklama: 'Geçen sezonun kısa kollu çizgili gömleği.' },
  { ad: 'Kaşmir Karışımlı Palto', kat: 'Kadın/Trençkot', sekil: 'trenckot', fiyat: 6900, kumas: '%80 yün, %20 kaşmir', renkler: ['Bordo'], bedenler: ['S', 'M'], stok: 0, durum: 'TASLAK', aciklama: 'Yeni sezon için hazırlanan uzun palto.' },
];

const varyant = new Map<string, { varyant_id: number; tanim: UrunTanimi }>();
let sayac = 0;
for (const t of TANIMLAR) {
  const gorseller = [...t.renkler, t.renkler[0]].slice(0, 4);
  const u = await db.urun.create({
    data: {
      kategori_id: kategori.get(t.kat)!, ad: t.ad, aciklama: t.aciklama, kumas: t.kumas, katalog_fiyati: t.fiyat,
      urun_durumu: t.durum ?? 'SATISTA',
      olusturma_tarihi: once(190 - sayac * 3),
      ...(t.indirim ? { indirimli_fiyat: t.indirim, indirim_baslangic: once(3), indirim_bitis: ekle(simdi, 20 * GUN) } : {}),
      gorseller: { create: await Promise.all(gorseller.map(async (r, sira) => ({ sira, dosya_yolu: await cizVeKaydet(t.sekil, r, sira === t.renkler.length ? 1 : 0) }))) },
      varyantlar: { create: t.renkler.flatMap((renk) => t.bedenler.map((beden) => ({ renk, beden }))) },
    },
    include: { varyantlar: true },
  });
  sayac += 1;
  for (const v of u.varyantlar) {
    varyant.set(`${t.ad}|${v.beden}|${v.renk}`, { varyant_id: v.varyant_id, tanim: t });
    if (t.stok) await parcaUret(v.varyant_id, t.stok);
  }
}

// --- Sipariş yardımcıları ---

const ADRES = 'Yahya Kaptan Mah. Deneme Sok. No: 5 D: 2, İzmit / Kocaeli';
let takip = 1000;
const takipNo = () => `KRG${takip++}TR`;
const bul = (anahtar: string) => {
  const v = varyant.get(anahtar);
  if (!v) throw new Error(`Varyant yok: ${anahtar}`);
  return v;
};

/** Teslim edilmiş mağaza siparişi; parçalar alıcının gardırobuna düşer. */
async function teslimSiparis(aliciId: number, teslimGun: number, kalemler: { v: string; fiyat?: number; kod?: string }[]) {
  const satirlar = [];
  for (const k of kalemler) {
    const { varyant_id, tanim } = bul(k.v);
    const kod = k.kod ?? (await parcaUret(varyant_id, 1))[0];
    const birim = k.kod
      ? await db.urunBirimi.create({ data: { varyant_id, etiket_kodu: kod } })
      : await db.urunBirimi.findUniqueOrThrow({ where: { etiket_kodu: kod } });
    await db.urunBirimi.update({ where: { birim_id: birim.birim_id }, data: { birim_durumu: 'MUSTERIDE', sahip_id: aliciId, olusturma_tarihi: once(teslimGun + 10) } });
    satirlar.push({ varyant_id, birim_id: birim.birim_id, birim_fiyat: k.fiyat ?? tanim.fiyat });
  }
  const tutar = satirlar.reduce((t, s) => t + s.birim_fiyat, 0);
  const bitti = teslimGun > 14;
  await db.siparis.create({
    data: {
      alici_id: aliciId, siparis_tipi: 'MAGAZA', siparis_durumu: bitti ? 'TAMAMLANDI' : 'TESLIM_EDILDI', teslimat_adresi: ADRES,
      kargo_takip_no: takipNo(), olusturma_tarihi: once(teslimGun + 3), odeme_tarihi: once(teslimGun + 3),
      kargo_tarihi: once(teslimGun + 2), teslim_tarihi: once(teslimGun), onay_tarihi: bitti ? once(teslimGun - 14) : null,
      kalemler: { create: satirlar },
      odeme: {
        create: {
          tutar, kargo_ucreti: tutar < 1500 ? 60 : 0, odeme_servis_ref: `SEED-${randomUUID()}`, odeme_tarihi: once(teslimGun + 3),
          odeme_durumu: bitti ? 'SERBEST' : 'EMANETTE', serbest_tarihi: bitti ? once(teslimGun - 14) : null,
        },
      },
    },
  });
  return satirlar.map((s) => s.birim_id);
}

async function ilanVer(saticiId: number, birimId: number, durum: DurumDerecesi, fiyat: number, aciklama: string, gun: number, satildi = false) {
  const birim = await db.urunBirimi.findUniqueOrThrow({ where: { birim_id: birimId }, include: { varyant: { include: { urun: true } }, kalemler: true } });
  const odenen = birim.kalemler.at(-1)!.birim_fiyat;
  const referans = Prisma.Decimal.min(odenen, birim.varyant.urun.katalog_fiyati);
  const a = (await fiyatAraliklari(referans)).find((x) => x.durum === durum)!;
  if (a.min.gt(fiyat) || a.max.lt(fiyat)) throw new Error(`Seed ilan fiyatı aralık dışında: ${fiyat} (${a.min}–${a.max})`);
  const sekil = TANIMLAR.find((t) => t.ad === birim.varyant.urun.ad)!.sekil;
  await db.urunBirimi.update({ where: { birim_id: birimId }, data: { birim_durumu: 'ILANDA' } });
  return db.ilan.create({
    data: {
      birim_id: birimId, satici_id: saticiId, durum_derecesi: durum, aciklama, fiyat,
      referans_fiyat: referans, min_fiyat: a.min, max_fiyat: a.max,
      ilan_durumu: satildi ? 'SATILDI' : 'YAYINDA', olusturma_tarihi: once(gun),
      gorseller: { create: await Promise.all([2, 1, 0].map(async (ton, sira) => ({ sira, dosya_yolu: await cizVeKaydet(sekil, birim.varyant.renk, ton) }))) },
    },
  });
}

type Asama = 'ODENDI' | 'KARGODA' | 'TESLIM_EDILDI' | 'TAMAMLANDI';
async function ikinciElSat(ilan: { ilan_id: number; birim_id: number; satici_id: number; fiyat: Prisma.Decimal }, aliciId: number, gun: number, asama: Asama) {
  const birim = await db.urunBirimi.findUniqueOrThrow({ where: { birim_id: ilan.birim_id } });
  const k = await komisyonHesapla(ilan.fiyat);
  const tamam = asama === 'TAMAMLANDI';
  const s = await db.siparis.create({
    data: {
      alici_id: aliciId, satici_id: ilan.satici_id, siparis_tipi: 'IKINCI_EL', siparis_durumu: asama, teslimat_adresi: ADRES,
      olusturma_tarihi: once(gun), odeme_tarihi: once(gun),
      ...(asama === 'ODENDI' ? {} : { kargo_takip_no: takipNo(), kargo_tarihi: once(gun, -12) }),
      ...(asama === 'TESLIM_EDILDI' || tamam ? { teslim_tarihi: once(gun - 1) } : {}),
      ...(tamam ? { onay_tarihi: once(gun - 2) } : {}),
      kalemler: { create: { varyant_id: birim.varyant_id, ilan_id: ilan.ilan_id, birim_id: ilan.birim_id, birim_fiyat: ilan.fiyat } },
      odeme: {
        create: {
          tutar: ilan.fiyat, kargo_ucreti: 60, komisyon_orani: k.oran, komisyon_tutari: k.komisyon, satici_net: k.net,
          odeme_servis_ref: `SEED-${randomUUID()}`, odeme_tarihi: once(gun),
          ...(tamam ? { odeme_durumu: 'SERBEST', serbest_tarihi: once(gun - 2) } : {}),
        },
      },
    },
    include: { kalemler: true },
  });
  await db.urunBirimi.update({
    where: { birim_id: ilan.birim_id },
    data: tamam ? { birim_durumu: 'MUSTERIDE', sahip_id: aliciId } : { birim_durumu: asama === 'ODENDI' ? 'ILANDA' : 'SEVKIYATTA' },
  });
  return s;
}

// --- Geçmiş satışlar (dashboard) ---

const gecmis: [number, string[]][] = [
  [165, ['Basic Tişört|M|Beyaz', 'Chino Pantolon|L|Camel']], [150, ['Klasik Trençkot|S|Camel']],
  [132, ['Keten Gömlek|M|Mavi', 'Pileli Etek|S|Gri']], [118, ['Yün Blazer Ceket|L|Gri']],
  [101, ['Kuşaklı Midi Elbise|M|Yeşil', 'Basic Tişört|L|Siyah']], [84, ['Kapüşonlu Şişme Mont|M|Yeşil']],
  [70, ['Chino Pantolon|M|Lacivert', 'Balıkçı Yaka Kazak|L|Haki']], [52, ['Klasik Trençkot|M|Camel', 'Yün Karışımlı Kazak|M|Bordo']],
  [41, ['Yün Blazer Ceket|M|Lacivert']], [26, ['Kapüşonlu Şişme Mont|S|Lacivert', 'Pileli Etek|M|Lacivert']],
];
for (const [i, [gun, kalemler]] of gecmis.entries()) {
  await teslimSiparis([mert, zeynep][i % 2].kullanici_id, gun, kalemler.map((v) => ({ v })));
}

// --- Elif: demo akışları ---

// Akış 2: kodu doğrulanacak trençkot (3.500 TL'ye alınmış, katalog 3.000 TL; SRS BR-07 örneği).
await teslimSiparis(elif.kullanici_id, 40, [{ v: 'Klasik Trençkot|M|Siyah', fiyat: 3500, kod: 'K7QXM29P4TRA' }]);
// BR-05: cayma süresi dolmamış kazak (feragat ekranı).
await teslimSiparis(elif.kullanici_id, 5, [{ v: 'Yün Karışımlı Kazak|M|Krem', kod: 'C6ZC29RNCQ6G' }]);

const [gomlek] = await teslimSiparis(elif.kullanici_id, 60, [{ v: 'Keten Gömlek|M|Beyaz' }]);
await ilanVer(elif.kullanici_id, gomlek, 'COK_IYI', 590, 'İki kez giyildi, ütülü olarak gönderilecek. Leke veya sökük yok.', 6);

// Akış 3: teslim edilmiş, kod bekleyen satış. Mert kodu girecek.
const [mont] = await teslimSiparis(elif.kullanici_id, 90, [{ v: 'Kapüşonlu Şişme Mont|M|Lacivert', kod: 'M4NT88HKW2XJ' }]);
await ikinciElSat(await ilanVer(elif.kullanici_id, mont, 'IYI', 2100, 'Bir kış giyildi. Sağ cepte hafif yıpranma var, fotoğrafta görünüyor.', 8, true), mert.kullanici_id, 3, 'TESLIM_EDILDI');

// Kargolanmayı bekleyen satış.
const [elbise] = await teslimSiparis(elif.kullanici_id, 75, [{ v: 'Kuşaklı Midi Elbise|S|Siyah' }]);
await ikinciElSat(await ilanVer(elif.kullanici_id, elbise, 'ETIKETLI_YENI', 1250, 'Etiketi üzerinde, hiç giyilmedi.', 5, true), zeynep.kullanici_id, 0, 'ODENDI');

// Tamamlanmış satış.
const [etek] = await teslimSiparis(elif.kullanici_id, 110, [{ v: 'Pileli Etek|M|Gri' }]);
await ikinciElSat(await ilanVer(elif.kullanici_id, etek, 'COK_IYI', 600, 'Az kullanıldı, pileleri bozulmamış.', 60, true), mert.kullanici_id, 50, 'TAMAMLANDI');

// Yönetici kararı bekleyen kod uyuşmazlığı.
const [kazak] = await teslimSiparis(elif.kullanici_id, 80, [{ v: 'Yün Karışımlı Kazak|S|Bordo' }]);
const u = await ikinciElSat(await ilanVer(elif.kullanici_id, kazak, 'IYI', 620, 'Birkaç kez giyildi, hafif tüylenme var.', 20, true), zeynep.kullanici_id, 6, 'TESLIM_EDILDI');
await db.siparis.update({ where: { siparis_id: u.siparis_id }, data: { kod_deneme_sayisi: 3 } });
await db.iadeTalebi.create({
  data: {
    siparis_id: u.siparis_id, kalem_id: u.kalemler[0].kalem_id, iade_tipi: 'KOD_UYUSMAZLIGI', iade_durumu: 'ADMIN_INCELEMESINDE',
    gerekce: 'Alıcı 3 kez hatalı etiket kodu girdi.', girilen_kodlar: 'C6ZC29RNCQ6H,C6ZC29RNCQ6H,C6ZC29RNCQ8H', acilis_tarihi: once(2),
    gorseller: { create: { dosya_yolu: await cizVeKaydet('etiket', 'Krem', 0, true), sira: 0 } },
  },
});

// --- Diğer yayındaki ilanlar ---

const [zTrenc] = await teslimSiparis(zeynep.kullanici_id, 130, [{ v: 'Klasik Trençkot|L|Camel' }]);
await ilanVer(zeynep.kullanici_id, zTrenc, 'COK_IYI', 1800, 'Bir sezon dikkatli kullanıldı, kuşağı ve tüm düğmeleri tam.', 4);
const [zElbise] = await teslimSiparis(zeynep.kullanici_id, 95, [{ v: 'Kuşaklı Midi Elbise|M|Yeşil' }]);
await ilanVer(zeynep.kullanici_id, zElbise, 'IYI', 720, 'Etek ucunda çok hafif iplik çekmesi var.', 3);
const [zKazak] = await teslimSiparis(zeynep.kullanici_id, 88, [{ v: 'Yün Karışımlı Kazak|L|Krem' }]);
await ilanVer(zeynep.kullanici_id, zKazak, 'KULLANILMIS', 400, 'Günlük kullanıldı, kollarında tüylenme var.', 2);

// --- Depoda hazırlanmayı bekleyen siparişler (Akış 1) ---

for (const [aliciId, kalemler, dk] of [
  [mert.kullanici_id, ['Chino Pantolon|M|Camel', 'Basic Tişört|M|Beyaz', 'Basic Tişört|M|Beyaz'], 600],
  [zeynep.kullanici_id, ['Pileli Etek|S|Lacivert'], 90],
] as const) {
  const satirlar = kalemler.map((k) => ({ varyant_id: bul(k).varyant_id, birim_fiyat: bul(k).tanim.fiyat }));
  const tutar = satirlar.reduce((t, s) => t + s.birim_fiyat, 0);
  const tarih = ekle(simdi, -dk * DAKIKA);
  await db.siparis.create({
    data: {
      alici_id: aliciId, siparis_tipi: 'MAGAZA', teslimat_adresi: ADRES, olusturma_tarihi: tarih, odeme_tarihi: tarih,
      kalemler: { create: satirlar },
      odeme: { create: { tutar, kargo_ucreti: tutar < 1500 ? 60 : 0, odeme_servis_ref: `SEED-${randomUUID()}`, odeme_tarihi: tarih } },
    },
  });
}

console.log(`Demo verisi hazır. Tüm demo hesapların şifresi: ${DEMO_SIFRE} (yalnızca yerel demo)`);
await db.$disconnect();
