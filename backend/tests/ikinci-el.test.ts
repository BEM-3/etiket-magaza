// Akış 2 ve 3: satıcı profili, kod doğrulama, ilan, satın alma, teslimat onayı
import { beforeEach, describe, expect, it } from 'vitest';
import { DAKIKA, ekle } from '../src/services/zaman.js';
import { db, GECERLI_IBAN, GECERLI_TC, ilanAc, istek, oyuncu, sahipliParca, satici, temizle, urun } from './yardimci.js';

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
});
