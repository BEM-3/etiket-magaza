// Akış 2 ve 3: satıcı profili, kod doğrulama, ilan, satın alma, teslimat onayı
import { beforeEach, describe, expect, it } from 'vitest';
import { hatirlatmaGonder, kargolanmayanlariIptalEt, rezervasyonlariBirak, teslimatlariOtomatikOnayla } from '../src/jobs/isler.js';
import { sonEpostalar } from '../src/services/eposta.js';
import { odemeServisi } from '../src/services/odeme.js';
import { DAKIKA, ekle, GUN } from '../src/services/zaman.js';
import {
  ADRES, db, GECERLI_IBAN, GECERLI_TC, ilanAc, istek, oyuncu, sahipliParca, satici, satinAl, takipNo, temizle, teslimBildir, teslimEdilmisIkinciEl, urun,
} from './yardimci.js';

beforeEach(temizle);

const kodDogrula = (o: Awaited<ReturnType<typeof oyuncu>>, etiket_kodu: string, ek: object = {}) =>
  istek(o, 'post', '/ilanlar/kod-dogrula', { etiket_kodu, ...ek });

describe('satıcı profili (FR-27, NFR-11, NFR-25)', () => {
  it('TC-15: geçersiz IBAN veya TC kaydedilmez', async () => {
    const o = await oyuncu();
    const kaydet = (iban: string, tc: string) => istek(o, 'put', '/satici/profil', { iban, tc });
    expect((await kaydet('TR330006100519786457841327', GECERLI_TC)).body.mesaj).toContain('IBAN geçersiz');
    expect((await kaydet(GECERLI_IBAN, '10000000145')).body.mesaj).toContain('TC kimlik numarası geçersiz');
    expect((await db.kullanici.findUniqueOrThrow({ where: { kullanici_id: o.id } })).iban_sifreli).toBeNull();
  });

  it('şifreli saklanır, yalnızca son 4 hane döner', async () => {
    const o = await oyuncu();
    const r = await istek(o, 'put', '/satici/profil', { iban: GECERLI_IBAN, tc: GECERLI_TC });
    expect(r.body).toEqual({ tamam: true, iban: '•••• 1326', tc: '•••• 0146' });
    const k = await db.kullanici.findUniqueOrThrow({ where: { kullanici_id: o.id } });
    expect(k.iban_sifreli).not.toContain('0061005');
    expect(k.tc_sifreli).not.toContain(GECERLI_TC);
  });

  it('profili eksik üye ilan veremez', async () => {
    const o = await oyuncu();
    const p = await sahipliParca(o.id);
    const r = await kodDogrula(o, p.etiket_kodu);
    expect([r.status, r.body.kod]).toEqual([403, 'PROFIL_EKSIK']);
  });
});

describe('kod doğrulama (FR-28, BR-03–BR-06, NFR-23)', () => {
  it('TC-06: başkasının kodu ile kayıtsız kod birebir aynı yanıtı verir', async () => {
    const [a, b] = [await satici(), await satici()];
    const p = await sahipliParca(a.id);
    const baskasi = await kodDogrula(b, p.etiket_kodu);
    const kayitsiz = await kodDogrula(b, 'ZZZZZZZZZZZZ');
    expect(baskasi.status).toBe(400);
    expect(baskasi.body.mesaj).toBe('Bu kod başka bir hesaba kayıtlı veya geçersiz.');
    expect([baskasi.status, baskasi.body]).toEqual([kayitsiz.status, kayitsiz.body]);
    // Depodaki (sahipsiz) parça da ayırt edilemez.
    const depodaki = await kodDogrula(b, (await urun({ stok: 1 })).kodlar[0]);
    expect(depodaki.body).toEqual(kayitsiz.body);
  });

  it('BR-06: 24 saatte 5 hatalı kodda ilan verme 24 saat kilitlenir', async () => {
    const o = await satici();
    const p = await sahipliParca(o.id);
    for (let i = 0; i < 4; i++) expect((await kodDogrula(o, 'ZZZZZZZZZZZZ')).status).toBe(400);
    expect((await kodDogrula(o, 'ZZZZZZZZZZZZ')).status).toBe(423);
    const r = await kodDogrula(o, p.etiket_kodu);
    expect([r.status, r.body.kod]).toEqual([423, 'ILAN_KILITLI']);
    await db.kullanici.update({ where: { kullanici_id: o.id }, data: { ilan_kilit_bitis: new Date(Date.now() - 1) } });
    expect((await kodDogrula(o, p.etiket_kodu)).status).toBe(200);
  });

  it('BR-06: 24 saatten eski hatalar sayılmaz; eşzamanlı denemeler sayacı aşamaz', async () => {
    const o = await satici();
    await db.kullanici.update({ where: { kullanici_id: o.id }, data: { kod_hata_sayisi: 4, kod_hata_baslangic: ekle(new Date(), -25 * 60 * DAKIKA) } });
    expect((await kodDogrula(o, 'ZZZZZZZZZZZZ')).status).toBe(400);
    const r = await Promise.all(Array.from({ length: 8 }, () => kodDogrula(o, 'ZZZZZZZZZZZZ')));
    expect(r.filter((x) => x.status === 400)).toHaveLength(3);
    expect(r.filter((x) => x.status === 423)).toHaveLength(5);
  });

  it('BR-04: ilandaki parça ikinci kez ilana konulamaz', async () => {
    const o = await satici();
    const p = await sahipliParca(o.id);
    expect((await ilanAc(o, p.etiket_kodu, 1800)).status).toBe(201);
    expect((await kodDogrula(o, p.etiket_kodu)).body.kod).toBe('ZATEN_ILANDA');
  });

  it('BR-05: cayma süresinde feragat gerekir ve feragat tarihi kaydedilir', async () => {
    const o = await satici();
    const p = await sahipliParca(o.id, { teslimGun: 5 });
    const r = await kodDogrula(o, p.etiket_kodu);
    expect([r.status, r.body.kod]).toEqual([409, 'FERAGAT_GEREKLI']);
    expect(r.body.mesaj).toContain('9 gün');
    expect((await kodDogrula(o, p.etiket_kodu, { feragat: true })).status).toBe(200);
    // Yalnızca doğrulamak feragat sayılmaz; ilan verilince kaydedilir.
    const kalem = () => db.siparisKalemi.findFirstOrThrow({ where: { birim_id: p.birim_id } });
    expect((await kalem()).cayma_feragat_tarihi).toBeNull();
    const d = await kodDogrula(o, p.etiket_kodu, { feragat: true });
    const { request, app, PNG } = await import('./yardimci.js');
    let q = request(app).post('/api/ilanlar').set('Authorization', `Bearer ${o.t}`).field('dogrulama_belirteci', d.body.dogrulama_belirteci)
      .field('durum_derecesi', 'COK_IYI').field('fiyat', '1800').field('aciklama', 'Temiz');
    for (let i = 0; i < 3; i++) q = q.attach('gorseller', PNG, 'a.png');
    expect((await q).status).toBe(201);
    expect((await kalem()).cayma_feragat_tarihi).toBeInstanceOf(Date);
  });

  it('NFR-02: doğrulama 500 ms içinde yanıt verir', async () => {
    const o = await satici();
    const p = await sahipliParca(o.id);
    await kodDogrula(o, p.etiket_kodu);
    const t = performance.now();
    await kodDogrula(o, p.etiket_kodu).expect(200);
    expect(performance.now() - t).toBeLessThan(500);
  });
});

describe('fiyat aralığı ve ilan (BR-07, BR-19, FR-29–FR-31)', () => {
  it('SRS örneği: 3.500 TL alış, 3.000 TL katalog → referans 3.000, Çok iyi 1.500–2.100', async () => {
    const o = await satici();
    const p = await sahipliParca(o.id, { odenen: 3500, katalog: 3000 });
    const r = await kodDogrula(o, p.etiket_kodu);
    expect(r.body).toMatchObject({ odenen_fiyat: 3500, katalog_fiyati: 3000, referans_fiyat: 3000, urun: { beden: 'M', renk: 'Siyah', kategori: 'Trençkot' } });
    const aralik = Object.fromEntries(r.body.araliklar.map((a: { durum: string; min: number; max: number }) => [a.durum, [a.min, a.max]]));
    expect(aralik).toEqual({ ETIKETLI_YENI: [2100, 2700], COK_IYI: [1500, 2100], IYI: [1050, 1650], KULLANILMIS: [600, 1200] });
  });

  it('TC-07: aralık dışındaki 2.200 TL reddedilir, sınır değerler kabul edilir', async () => {
    const o = await satici();
    const p = await sahipliParca(o.id, { odenen: 3500, katalog: 3000 });
    const r = await ilanAc(o, p.etiket_kodu, 2200);
    expect(r.status).toBe(400);
    expect(r.body.mesaj).toBe('Fiyat 1.500 TL ile 2.100 TL arasında olmalıdır.');
    expect((await ilanAc(o, p.etiket_kodu, 1499.99)).status).toBe(400);
    expect(await db.ilan.count()).toBe(0);
    expect((await db.urunBirimi.findUniqueOrThrow({ where: { birim_id: p.birim_id } })).birim_durumu).toBe('MUSTERIDE');
    expect((await ilanAc(o, p.etiket_kodu, 2100)).status).toBe(201);
  });

  it('BR-19: alt sınır en az 50 TL; hiçbir durumda 50 TL’ye ulaşmayan parça ilana konulamaz', async () => {
    const o = await satici();
    const r = await kodDogrula(o, (await sahipliParca(o.id, { odenen: 100, katalog: 100 })).etiket_kodu);
    const a = Object.fromEntries(r.body.araliklar.map((x: { durum: string }) => [x.durum, x]));
    expect(a.COK_IYI).toMatchObject({ min: 50, max: 70, uygun: true });
    expect(a.KULLANILMIS).toMatchObject({ max: 40, uygun: false });
    const ucuz = await kodDogrula(o, (await sahipliParca(o.id, { odenen: 50, katalog: 50 })).etiket_kodu);
    expect([ucuz.status, ucuz.body.kod]).toEqual([409, 'FIYAT_DUSUK']);
  });

  it('3–8 fotoğraf ve en fazla 500 karakter açıklama zorunludur; başkasının doğrulaması kullanılamaz', async () => {
    const [o, baska] = [await satici(), await satici()];
    const p = await sahipliParca(o.id);
    expect((await ilanAc(o, p.etiket_kodu, 1800, 'COK_IYI', 2)).body.mesaj).toContain('3 ile 8 arasında');
    expect((await ilanAc(o, p.etiket_kodu, 1800, 'COK_IYI', 9)).body.mesaj).toContain('En fazla 8');
    const { request, app, PNG } = await import('./yardimci.js');
    const d = await kodDogrula(o, p.etiket_kodu);
    const gonder = (t: string, aciklama: string) => {
      let q = request(app).post('/api/ilanlar').set('Authorization', `Bearer ${t}`).field('dogrulama_belirteci', d.body.dogrulama_belirteci)
        .field('durum_derecesi', 'COK_IYI').field('fiyat', '1800').field('aciklama', aciklama);
      for (let i = 0; i < 3; i++) q = q.attach('gorseller', PNG, 'a.png');
      return q;
    };
    expect((await gonder(o.t, 'x'.repeat(501))).body.mesaj).toContain('en fazla 500');
    expect((await gonder(baska.t, 'Temiz')).body.kod).toBe('DOGRULAMA_BITTI');
    const r = await Promise.all([gonder(o.t, 'Temiz'), gonder(o.t, 'Temiz')]);
    expect(r.map((x) => x.status).sort()).toEqual([201, 409]);
  });

  it('FR-32, NFR-12: ilan detayı satıcının yalnızca adını ve soyadının baş harfini gösterir', async () => {
    const o = await satici();
    const { body } = await ilanAc(o, (await sahipliParca(o.id)).etiket_kodu, 1800);
    const r = await istek(null, 'get', `/ilanlar/${body.ilan_id}`);
    expect(r.body).toMatchObject({ satici: 'Elif S.', satici_satis_sayisi: 0, sahibi_mi: false, durum: { ad: 'Çok iyi' } });
    expect(r.text).not.toMatch(/Sarı|etiket_kodu|@test\.local|TEST0/);
    expect((await istek(o, 'get', `/ilanlar/${body.ilan_id}`)).body.sahibi_mi).toBe(true);
    const liste = await istek(null, 'get', '/vitrin?tur=ikinci_el&durum=COK_IYI');
    expect(liste.body.kayitlar[0]).toMatchObject({ fiyat: 1800, eski_fiyat: 3000, durum: 'Çok iyi' });
    expect((await istek(null, 'get', '/vitrin?tur=ikinci_el&durum=IYI')).body.toplam).toBe(0);
  });
});

describe('ilan yönetimi (FR-43, BR-20)', () => {
  it('fiyat 24 saatte bir ve aralık içinde değişir; kaldırınca parça müşteriye döner', async () => {
    const o = await satici();
    const p = await sahipliParca(o.id);
    const { ilan_id } = (await ilanAc(o, p.etiket_kodu, 1800)).body;
    const fiyat = (f: number) => istek(o, 'patch', `/ilanlar/${ilan_id}/fiyat`, { fiyat: f });
    expect((await fiyat(2101)).body.kod).toBe('FIYAT_ARALIGI');
    await fiyat(1700).expect(200);
    expect((await fiyat(1600)).body.kod).toBe('FIYAT_SIKLIK');
    await db.ilan.update({ where: { ilan_id }, data: { son_fiyat_degisikligi: ekle(new Date(), -25 * 60 * DAKIKA) } });
    await fiyat(1600).expect(200);
    await istek(o, 'post', `/ilanlar/${ilan_id}/kaldir`).expect(200);
    expect((await db.urunBirimi.findUniqueOrThrow({ where: { birim_id: p.birim_id } })).birim_durumu).toBe('MUSTERIDE');
    expect((await istek(null, 'get', `/ilanlar/${ilan_id}`)).status).toBe(404);
  });

  it('başkasının ilanı düzenlenemez; rezerve ilanda fiyat ve kaldırma engellenir', async () => {
    const [o, baska] = [await satici(), await oyuncu()];
    const { ilan_id } = (await ilanAc(o, (await sahipliParca(o.id)).etiket_kodu, 1800)).body;
    expect((await istek(baska, 'patch', `/ilanlar/${ilan_id}/fiyat`, { fiyat: 1700 })).status).toBe(403);
    expect((await istek(baska, 'post', `/ilanlar/${ilan_id}/kaldir`)).status).toBe(403);
    await istek(baska, 'post', `/ilanlar/${ilan_id}/satin-al`).expect(201);
    expect((await istek(o, 'patch', `/ilanlar/${ilan_id}/fiyat`, { fiyat: 1700 })).body.kod).toBe('REZERVE');
    expect((await istek(o, 'post', `/ilanlar/${ilan_id}/kaldir`)).body.kod).toBe('REZERVE');
  });
});

describe('satın alma (FR-21–FR-24, BR-13, BR-22, BR-29, BR-30, NFR-15)', () => {
  const kur = async (fiyat = 1800) => {
    const s = await satici();
    const p = await sahipliParca(s.id, { odenen: 3500, katalog: 3000 });
    return { s, p, ilan_id: (await ilanAc(s, p.etiket_kodu, fiyat)).body.ilan_id as number };
  };

  it('TC-08: 1.800 TL satışta komisyon 270 TL, net 1.530 TL; kargo 60 TL ayrı tutulur', async () => {
    const { ilan_id } = await kur();
    const siparis_id = await satinAl(await oyuncu(), ilan_id);
    const o = await db.odeme.findUniqueOrThrow({ where: { siparis_id } });
    expect([o.tutar, o.kargo_ucreti, o.komisyon_orani, o.komisyon_tutari, o.satici_net].map(Number)).toEqual([1800, 60, 0.15, 270, 1530]);
    expect(o.odeme_durumu).toBe('EMANETTE');
    expect((await db.ilan.findUniqueOrThrow({ where: { ilan_id } })).ilan_durumu).toBe('SATILDI');
  });

  it('BR-13 kademe sınırları', async () => {
    const { komisyonHesapla } = await import('../src/services/fiyat.js');
    const { Prisma } = await import('@prisma/client');
    for (const [f, oran] of [[50, 0.2], [500, 0.2], [500.01, 0.15], [2000, 0.15], [2000.01, 0.12]]) {
      expect(Number((await komisyonHesapla(new Prisma.Decimal(f))).oran), String(f)).toBe(oran);
    }
  });

  it('TC-09: üye kendi ilanını API ile satın alamaz', async () => {
    const { s, ilan_id } = await kur();
    const r = await istek(s, 'post', `/ilanlar/${ilan_id}/satin-al`);
    expect([r.status, r.body.mesaj]).toEqual([403, 'Kendi ilanınızı satın alamazsınız.']);
    expect((await istek(null, 'post', `/ilanlar/${ilan_id}/satin-al`)).status).toBe(401);
  });

  it('TC-10: aynı ilana eşzamanlı iki satın almadan yalnızca biri başarılı olur', async () => {
    const { ilan_id } = await kur();
    const alicilar = await Promise.all([oyuncu(), oyuncu(), oyuncu()]);
    const r = await Promise.all(alicilar.map((a) => istek(a, 'post', `/ilanlar/${ilan_id}/satin-al`)));
    expect(r.map((x) => x.status).sort()).toEqual([201, 409, 409]);
  });

  it('BR-22: süresi dolan rezervasyon yayına döner; eski oturumla ödeme siparişe dönüşmez ve iade edilir', async () => {
    const { ilan_id } = await kur();
    const [a, b] = [await oyuncu(), await oyuncu()];
    const ilk = await istek(a, 'post', `/ilanlar/${ilan_id}/satin-al`);
    expect(await rezervasyonlariBirak(ekle(new Date(), 14 * DAKIKA))).toBe(0);
    expect(await rezervasyonlariBirak(ekle(new Date(), 16 * DAKIKA))).toBe(1);
    expect((await db.ilan.findUniqueOrThrow({ where: { ilan_id } })).ilan_durumu).toBe('YAYINDA');
    await istek(b, 'post', `/ilanlar/${ilan_id}/satin-al`).expect(201);
    const r = await istek(a, 'post', '/odeme/sonuc', { belirtec: ilk.body.odeme_belirteci, basarili: true, adres: ADRES });
    expect([r.status, r.body.kod]).toEqual([409, 'REZERVASYON_BITTI']);
    expect(odemeServisi.iadeler).toEqual([expect.objectContaining({ tutar: 1860 })]);
    expect(await db.siparis.count({ where: { siparis_tipi: 'IKINCI_EL' } })).toBe(0);
  });

  it('başarısız ödeme ilanı hemen yayına döndürür', async () => {
    const { ilan_id } = await kur();
    const a = await oyuncu();
    const { body } = await istek(a, 'post', `/ilanlar/${ilan_id}/satin-al`);
    expect((await istek(a, 'post', '/odeme/sonuc', { belirtec: body.odeme_belirteci, basarili: false })).status).toBe(402);
    expect((await db.ilan.findUniqueOrThrow({ where: { ilan_id } })).ilan_durumu).toBe('YAYINDA');
  });

  it('ikinci elden alınan parçada referans fiyat, ikinci el satış fiyatına düşer (BR-07, BR-18)', async () => {
    const { satici: s, alici, parca, siparisId } = await teslimEdilmisIkinciEl(1800);
    await istek(alici, 'post', `/siparisler/${siparisId}/teslimat-onayi`, { etiket_kodu: parca.etiket_kodu }).expect(200);
    await istek(alici, 'put', '/satici/profil', { iban: GECERLI_IBAN, tc: GECERLI_TC }).expect(200);
    const r = await kodDogrula(alici, parca.etiket_kodu);
    expect(r.body.referans_fiyat).toBe(1800);
    expect((await kodDogrula(s, parca.etiket_kodu)).body.kod).toBe('KOD_HATALI');
  });
});

describe('satıcı kargosu (FR-33, BR-09)', () => {
  it('kargo no girilince parça sevkiyata geçer; teslimde sahiplik değişmez; başkası giremez', async () => {
    const s = await satici();
    const p = await sahipliParca(s.id);
    const alici = await oyuncu('UYE', { ad: 'Mert', soyad: 'Aydın' });
    const id = await satinAl(alici, (await ilanAc(s, p.etiket_kodu, 1800)).body.ilan_id);
    const panel = (await istek(s, 'get', '/satici/panel')).body;
    expect(panel.satislar[0]).toMatchObject({ alici: 'Mert A.', teslimat_adresi: ADRES });
    expect((await istek(alici, 'post', `/satici/siparisler/${id}/kargo`, { takip_no: takipNo() })).status).toBe(403);
    const no = takipNo();
    await istek(s, 'post', `/satici/siparisler/${id}/kargo`, { takip_no: no }).expect(200);
    expect((await istek(s, 'get', '/satici/panel')).body.satislar[0].teslimat_adresi).toBeNull();
    await teslimBildir(no).expect(200);
    expect(await db.urunBirimi.findUniqueOrThrow({ where: { birim_id: p.birim_id } })).toMatchObject({ birim_durumu: 'SEVKIYATTA', sahip_id: s.id });
  });

  it('3 iş günü dolunca sipariş iptal, ödeme iade, ilan yayında ve satıcıya 1 uyarı', async () => {
    const s = await satici();
    const p = await sahipliParca(s.id);
    const { ilan_id } = (await ilanAc(s, p.etiket_kodu, 1800)).body;
    const siparis_id = await satinAl(await oyuncu(), ilan_id);
    await db.siparis.update({ where: { siparis_id }, data: { odeme_tarihi: new Date('2026-11-30T09:00:00Z') } });
    expect(await kargolanmayanlariIptalEt(new Date('2026-12-03T20:00:00Z'))).toBe(0);
    expect(await kargolanmayanlariIptalEt(new Date('2026-12-03T21:30:00Z'))).toBe(1);
    expect(await kargolanmayanlariIptalEt(new Date('2026-12-03T21:30:00Z'))).toBe(0);
    const sp = await db.siparis.findUniqueOrThrow({ where: { siparis_id }, include: { odeme: true } });
    expect([sp.siparis_durumu, sp.odeme!.odeme_durumu]).toEqual(['IPTAL', 'IADE_EDILDI']);
    expect((await db.ilan.findUniqueOrThrow({ where: { ilan_id } })).ilan_durumu).toBe('YAYINDA');
    expect((await db.kullanici.findUniqueOrThrow({ where: { kullanici_id: s.id } })).uyari_sayisi).toBe(1);
    expect(odemeServisi.iadeler).toEqual([expect.objectContaining({ tutar: 1860 })]);
  });

  it('BR-17: üçüncü uyarıda hesap askıya alınır ve tüm ilanları kaldırılır', async () => {
    const s = await satici({ uyari_sayisi: 2 });
    const [p1, p2] = [await sahipliParca(s.id), await sahipliParca(s.id)];
    const i1 = (await ilanAc(s, p1.etiket_kodu, 1800)).body.ilan_id;
    const i2 = (await ilanAc(s, p2.etiket_kodu, 1800)).body.ilan_id;
    const siparis_id = await satinAl(await oyuncu(), i1);
    await db.siparis.update({ where: { siparis_id }, data: { odeme_tarihi: ekle(new Date(), -20 * GUN) } });
    await kargolanmayanlariIptalEt();
    expect((await db.kullanici.findUniqueOrThrow({ where: { kullanici_id: s.id } })).hesap_durumu).toBe('ASKIDA');
    const ilanlar = await db.ilan.findMany({ where: { ilan_id: { in: [i1, i2] } } });
    expect(ilanlar.map((i) => i.ilan_durumu)).toEqual(['KALDIRILDI', 'KALDIRILDI']);
    expect(await db.urunBirimi.count({ where: { sahip_id: s.id, birim_durumu: 'MUSTERIDE' } })).toBe(2);
  });
});

describe('teslimat onayı (FR-34–FR-36, BR-10–BR-12)', () => {
  const dene = (d: Awaited<ReturnType<typeof teslimEdilmisIkinciEl>>, kod: string) =>
    istek(d.alici, 'post', `/siparisler/${d.siparisId}/teslimat-onayi`, { etiket_kodu: kod });

  it('TC-11: doğru kodda ödeme SERBEST, sahiplik alıcıda; tekrar onaylanamaz', async () => {
    const d = await teslimEdilmisIkinciEl();
    expect((await dene(d, d.parca.etiket_kodu.toLowerCase().replace(/(.{4})/g, '$1-'))).status).toBe(200);
    const s = await db.siparis.findUniqueOrThrow({ where: { siparis_id: d.siparisId }, include: { odeme: true } });
    expect([s.siparis_durumu, s.odeme!.odeme_durumu]).toEqual(['TAMAMLANDI', 'SERBEST']);
    expect(await db.urunBirimi.findUniqueOrThrow({ where: { birim_id: d.parca.birim_id } })).toMatchObject({ sahip_id: d.alici.id, birim_durumu: 'MUSTERIDE' });
    expect((await istek(d.alici, 'get', '/gardirop')).body).toHaveLength(1);
    expect((await istek(d.satici, 'get', '/gardirop')).body).toHaveLength(0);
    expect((await dene(d, d.parca.etiket_kodu)).status).toBe(409);
    expect((await istek(d.satici, 'get', '/satici/panel')).body.ozet).toMatchObject({ tamamlanan_satis: 1, bekleyen_hakedis: 1530 });
  });

  it('TC-12: 3 hatalı kodda uyuşmazlık açılır, üç kod saklanır, ödeme emanette kalır', async () => {
    const d = await teslimEdilmisIkinciEl();
    const admin = await oyuncu('ADMIN');
    expect((await dene(d, 'YANLISKOD001')).body).toMatchObject({ kod: 'KOD_ESLESMEDI', kalan: 2 });
    expect((await dene(d, 'YANLISKOD002')).body.kalan).toBe(1);
    expect((await istek(admin, 'get', '/admin/uyusmazliklar')).body).toHaveLength(0);
    expect((await istek(d.alici, 'get', '/siparisler')).body[0].uyusmazlik).toBeNull();
    expect((await dene(d, 'YANLISKOD003')).body.kod).toBe('KOD_UYUSMAZLIGI');
    const i = await db.iadeTalebi.findFirstOrThrow();
    expect(i).toMatchObject({ iade_tipi: 'KOD_UYUSMAZLIGI', iade_durumu: 'ADMIN_INCELEMESINDE', girilen_kodlar: 'YANLISKOD001,YANLISKOD002,YANLISKOD003' });
    expect((await db.odeme.findUniqueOrThrow({ where: { siparis_id: d.siparisId } })).odeme_durumu).toBe('EMANETTE');
    expect((await dene(d, d.parca.etiket_kodu)).status).toBe(409);
    expect((await istek(admin, 'get', '/admin/uyusmazliklar')).body).toHaveLength(1);
    // Uyuşmazlık sürerken otomatik onay işlemez.
    expect(await teslimatlariOtomatikOnayla(ekle(new Date(), 30 * GUN))).toBe(0);
  });

  it('eşzamanlı hatalı denemeler hakkı aşamaz ve tek kayıt açar', async () => {
    const d = await teslimEdilmisIkinciEl();
    await Promise.all(Array.from({ length: 6 }, (_, i) => dene(d, `YANLISKOD00${i}`)));
    expect((await db.siparis.findUniqueOrThrow({ where: { siparis_id: d.siparisId } })).kod_deneme_sayisi).toBe(3);
    const kayitlar = await db.iadeTalebi.findMany();
    expect(kayitlar).toHaveLength(1);
    expect(kayitlar[0].girilen_kodlar!.split(',')).toHaveLength(3);
  });

  it('bir hatalı denemeden sonra doğru kod uyuşmazlık doğurmaz', async () => {
    const d = await teslimEdilmisIkinciEl();
    await dene(d, 'YANLISKOD001');
    expect((await dene(d, d.parca.etiket_kodu)).status).toBe(200);
    expect((await istek(d.alici, 'get', '/siparisler')).body[0].uyusmazlik).toBeNull();
    expect((await istek(await oyuncu('ADMIN'), 'get', '/admin/uyusmazliklar?durum=sonuclanan')).body).toHaveLength(0);
  });

  it('başkasının siparişi onaylanamaz; teslim edilmeden kod girilemez', async () => {
    const d = await teslimEdilmisIkinciEl();
    expect((await istek(await oyuncu(), 'post', `/siparisler/${d.siparisId}/teslimat-onayi`, { etiket_kodu: d.parca.etiket_kodu })).status).toBe(403);
    await db.siparis.update({ where: { siparis_id: d.siparisId }, data: { siparis_durumu: 'KARGODA' } });
    expect((await dene(d, d.parca.etiket_kodu)).status).toBe(409);
  });

  it('BR-12: 5. günde bir kez hatırlatma, 7. günde otomatik onay', async () => {
    const d = await teslimEdilmisIkinciEl();
    const t = (g: number) => ekle(new Date(), g * GUN);
    sonEpostalar.length = 0;
    expect(await hatirlatmaGonder(t(4))).toBe(0);
    expect(await hatirlatmaGonder(t(5.2))).toBe(1);
    expect(await hatirlatmaGonder(t(6.2))).toBe(0);
    expect(sonEpostalar[0].metin).toContain('2 gün içinde');
    expect(await teslimatlariOtomatikOnayla(t(6.9))).toBe(0);
    expect(await teslimatlariOtomatikOnayla(t(7.1))).toBe(1);
    const s = await db.siparis.findUniqueOrThrow({ where: { siparis_id: d.siparisId }, include: { odeme: true } });
    expect([s.siparis_durumu, s.odeme!.odeme_durumu]).toEqual(['TAMAMLANDI', 'SERBEST']);
  });
});
