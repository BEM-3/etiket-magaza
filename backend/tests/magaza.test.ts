// Akış 1: katalog → stok → sipariş → depo → teslim → gardırop
import { beforeEach, describe, expect, it } from 'vitest';
import { magazaSiparisleriniTamamla } from '../src/jobs/isler.js';
import { odemeServisi } from '../src/services/odeme.js';
import { ekle, GUN } from '../src/services/zaman.js';
import { ADRES, app, db, istek, oyuncu, PNG, request, takipNo, temizle, teslimBildir, urun, type Oyuncu } from './yardimci.js';

beforeEach(temizle);

async function magazaOde(o: Oyuncu, kalemler: { varyant_id: number; adet: number }[]) {
  const r = await istek(o, 'post', '/odeme/magaza', { kalemler, adres: ADRES });
  if (r.status !== 201) return r;
  return istek(o, 'post', '/odeme/sonuc', { belirtec: r.body.odeme_belirteci, basarili: true });
}

describe('katalog (FR-07–FR-11, NFR-21)', () => {
  const olustur = (o: Oyuncu, kategori_id: number, dosyalar: [Buffer, string][] = [[PNG, 'a.png']], ek: Record<string, string> = {}) => {
    let r = request(app).post('/api/katalog/urunler').set('Authorization', `Bearer ${o.t}`);
    const alanlar = { ad: 'Yün Kazak', aciklama: 'Bisiklet yaka yün kazak', kumas: 'Yün', katalog_fiyati: '1200', kategori_id: String(kategori_id), ...ek };
    for (const [k, v] of Object.entries(alanlar)) r = r.field(k, v);
    for (const [b, ad] of dosyalar) r = r.attach('gorseller', b, ad);
    return r;
  };

  it('ürün taslak açılır, varyantsız satışa çıkamaz, satışa açılınca vitrinde görünür', async () => {
    const o = await oyuncu('KATALOG');
    const k = await istek(o, 'post', '/katalog/kategoriler', { ad: 'Kadın' });
    const u = await olustur(o, k.body.kategori_id);
    expect(u.status).toBe(201);
    expect(u.body.urun_durumu).toBe('TASLAK');
    const yol = `/katalog/urunler/${u.body.urun_id}`;
    expect((await istek(o, 'patch', `${yol}/durum`, { urun_durumu: 'SATISTA' })).body.mesaj).toContain('en az bir beden ve renk');
    await istek(o, 'post', `${yol}/varyantlar`, { beden: 'M', renk: 'Krem' }).expect(201);
    expect((await istek(o, 'post', `${yol}/varyantlar`, { beden: 'm', renk: 'KREM' })).status).toBe(409);
    expect((await istek(null, 'get', '/vitrin')).body.toplam).toBe(0);
    await istek(o, 'patch', `${yol}/durum`, { urun_durumu: 'SATISTA' }).expect(200);
    expect((await istek(null, 'get', '/vitrin')).body.toplam).toBe(1);
    await istek(o, 'patch', `${yol}/durum`, { urun_durumu: 'KALDIRILDI' }).expect(200);
    expect((await istek(null, 'get', `/vitrin/urunler/${u.body.urun_id}`)).status).toBe(404);
  });

  it('görsel: en az 1, en fazla 8, yalnızca JPG/PNG içeriği ve en fazla 5 MB', async () => {
    const o = await oyuncu('KATALOG');
    const { kategori_id } = await db.kategori.create({ data: { ad: 'K' } });
    expect((await olustur(o, kategori_id, [])).body.mesaj).toContain('1 ile 8 arasında');
    expect((await olustur(o, kategori_id, Array.from({ length: 9 }, (_, i) => [PNG, `${i}.png`]))).body.mesaj).toContain('En fazla 8');
    expect((await olustur(o, kategori_id, [[Buffer.from('<svg onload=alert(1)>'), 'sahte.png']])).body.mesaj).toContain('JPG veya PNG');
    expect((await olustur(o, kategori_id, [[Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]), 'buyuk.png']])).body.mesaj).toContain('5 MB');
    expect(await db.urun.count()).toBe(0);
  });

  it('kategori ağacı en fazla 3 seviyedir', async () => {
    const o = await oyuncu('KATALOG');
    const ekle3 = (ad: string, ust?: number) => istek(o, 'post', '/katalog/kategoriler', { ad, ust_kategori_id: ust });
    const a = await ekle3('Kadın');
    const b = await ekle3('Dış Giyim', a.body.kategori_id);
    const c = await ekle3('Trençkot', b.body.kategori_id);
    expect(c.status).toBe(201);
    const d = await ekle3('Kısa', c.body.kategori_id);
    expect(d.status).toBe(400);
    expect(d.body.mesaj).toContain('en fazla 3 seviye');
    expect((await istek(o, 'delete', `/katalog/kategoriler/${a.body.kategori_id}`)).status).toBe(409);
  });

  it('tarihli indirim yalnızca aralığında geçerlidir', async () => {
    const o = await oyuncu('KATALOG');
    const { urun_id } = await urun({ fiyat: 1000 });
    const yol = `/katalog/urunler/${urun_id}/indirim`;
    const indirim = (f: number, b: number, s: number) =>
      istek(o, 'put', yol, { indirimli_fiyat: f, indirim_baslangic: ekle(new Date(), b * GUN), indirim_bitis: ekle(new Date(), s * GUN) });
    expect((await indirim(1000, -1, 1)).status).toBe(400);
    expect((await indirim(800, 2, 1)).status).toBe(400);
    await indirim(800, -1, 1).expect(200);
    expect((await istek(null, 'get', `/vitrin/urunler/${urun_id}`)).body).toMatchObject({ fiyat: 800, eski_fiyat: 1000 });
    await indirim(800, 1, 2).expect(200);
    expect((await istek(null, 'get', `/vitrin/urunler/${urun_id}`)).body).toMatchObject({ fiyat: 1000, eski_fiyat: null });
  });
});

describe('vitrin filtreleri (FR-12)', () => {
  it('kategori alt ağacı, beden, fiyat ve Türkçe arama', async () => {
    const { varyant_id } = await urun({ fiyat: 1000, ad: 'Şişme Mont', beden: 'L' });
    await urun({ fiyat: 300, ad: 'Keten Gömlek', beden: 'S' });
    const u = await db.urunVaryant.findUniqueOrThrow({ where: { varyant_id }, include: { urun: true } });
    const ust = await db.kategori.create({ data: { ad: 'Kadın' } });
    await db.kategori.update({ where: { kategori_id: u.urun.kategori_id }, data: { ust_kategori_id: ust.kategori_id } });
    const ara = async (s: string) => (await istek(null, 'get', `/vitrin?${s}`)).body.kayitlar.map((k: { ad: string }) => k.ad);
    expect(await ara(`kategori_id=${ust.kategori_id}`)).toEqual(['Şişme Mont']);
    expect(await ara('beden=S')).toEqual(['Keten Gömlek']);
    expect(await ara('min=500')).toEqual(['Şişme Mont']);
    expect(await ara('max=500&min=')).toEqual(['Keten Gömlek']);
    expect(await ara(`q=${encodeURIComponent('ŞİŞME')}`)).toEqual(['Şişme Mont']);
    expect(await ara('tur=ikinci_el')).toEqual([]);
  });
});

describe('sepet ve ödeme', () => {
  it('TC-14: 1.499 TL sepette 60 TL, 1.500 TL sepette 0 TL kargo (BR-25)', async () => {
    const o = await oyuncu();
    for (const [fiyat, kargo] of [[1499, 60], [1500, 0]]) {
      const { varyant_id } = await urun({ fiyat, stok: 1 });
      const ozet = await istek(null, 'post', '/odeme/sepet-ozeti', { kalemler: [{ varyant_id, adet: 1 }] });
      expect(ozet.body).toMatchObject({ tutar: fiyat, kargo, toplam: fiyat + kargo });
      const s = await magazaOde(o, [{ varyant_id, adet: 1 }]);
      const odeme = await db.odeme.findUniqueOrThrow({ where: { siparis_id: s.body.siparis_id } });
      expect([Number(odeme.tutar), Number(odeme.kargo_ucreti), odeme.odeme_durumu]).toEqual([fiyat, kargo, 'EMANETTE']);
    }
  });

  it('her adet ayrı kalemdir (BR-28) ve aynı varyanttan en fazla 10 adet alınır (BR-26)', async () => {
    const o = await oyuncu();
    const { varyant_id } = await urun({ stok: 12 });
    expect((await magazaOde(o, [{ varyant_id, adet: 6 }, { varyant_id, adet: 5 }])).body.mesaj).toContain('en fazla 10 adet');
    const s = await magazaOde(o, [{ varyant_id, adet: 10 }]);
    expect(await db.siparisKalemi.count({ where: { siparis_id: s.body.siparis_id } })).toBe(10);
    // BR-27: 12 depoda − 10 ayrılmış = 2
    expect((await istek(null, 'post', '/odeme/sepet-ozeti', { kalemler: [{ varyant_id, adet: 3 }] })).body.satirlar[0].sorun).toBe('Stokta yalnızca 2 adet kaldı.');
  });

  it('son parçaya eşzamanlı iki ödeme: biri sipariş olur, diğeri iade edilir (FR-22, BR-27)', async () => {
    const [a, b] = [await oyuncu(), await oyuncu()];
    const { varyant_id } = await urun({ fiyat: 500, stok: 1 });
    const kalemler = [{ varyant_id, adet: 1 }];
    const t = await Promise.all([a, b].map(async (o) => (await istek(o, 'post', '/odeme/magaza', { kalemler, adres: ADRES })).body.odeme_belirteci));
    const r = await Promise.all([a, b].map((o, i) => istek(o, 'post', '/odeme/sonuc', { belirtec: t[i], basarili: true })));
    expect(r.map((x) => x.status).sort()).toEqual([201, 409]);
    expect(r.find((x) => x.status === 409)!.body.mesaj).toContain('Ödemeniz iade edildi');
    expect(await db.siparis.count()).toBe(1);
    expect(odemeServisi.iadeler).toEqual([expect.objectContaining({ tutar: 560 })]);
  });

  it('aynı ödeme sonucu iki kez gelirse tek sipariş oluşur ve iade yapılmaz', async () => {
    const o = await oyuncu();
    const { varyant_id } = await urun({ stok: 5 });
    const { body } = await istek(o, 'post', '/odeme/magaza', { kalemler: [{ varyant_id, adet: 1 }], adres: ADRES });
    const r = await Promise.all([1, 2, 3].map(() => istek(o, 'post', '/odeme/sonuc', { belirtec: body.odeme_belirteci, basarili: true })));
    expect(r.map((x) => x.status).sort()).toEqual([201, 409, 409]);
    expect(await db.siparis.count()).toBe(1);
    expect(odemeServisi.iadeler).toEqual([]);
  });

  it('başarısız ödeme sipariş oluşturmaz; başkasının oturumu kullanılamaz; personel sipariş veremez', async () => {
    const o = await oyuncu();
    const { varyant_id } = await urun({ stok: 1 });
    const kalemler = [{ varyant_id, adet: 1 }];
    const { body } = await istek(o, 'post', '/odeme/magaza', { kalemler, adres: ADRES });
    expect((await istek(o, 'post', '/odeme/sonuc', { belirtec: body.odeme_belirteci, basarili: false })).status).toBe(402);
    expect((await istek(await oyuncu(), 'post', '/odeme/sonuc', { belirtec: body.odeme_belirteci, basarili: true })).status).toBe(403);
    expect((await istek(await oyuncu('KATALOG'), 'post', '/odeme/magaza', { kalemler, adres: ADRES })).status).toBe(403);
    expect(await db.siparis.count()).toBe(0);
  });
});

describe('depo (FR-13, FR-16–FR-18)', () => {
  it('stok girişi adet kadar benzersiz kod üretir', async () => {
    const depo = await oyuncu('DEPO');
    const { varyant_id } = await urun();
    const r = await istek(depo, 'post', '/depo/stok', { varyant_id, adet: 50 });
    expect(r.status).toBe(201);
    expect(new Set(r.body.kodlar).size).toBe(50);
    expect(await db.urunBirimi.count({ where: { varyant_id, birim_durumu: 'DEPODA', sahip_id: null } })).toBe(50);
    for (const adet of [0, -1, 1.5, 501]) expect((await istek(depo, 'post', '/depo/stok', { varyant_id, adet })).status).toBe(400);
  });

  it('siparişler en eskiden yeniye listelenir', async () => {
    const [depo, o] = [await oyuncu('DEPO'), await oyuncu()];
    const { varyant_id } = await urun({ stok: 5 });
    const ilk = (await magazaOde(o, [{ varyant_id, adet: 1 }])).body.siparis_id;
    const ikinci = (await magazaOde(o, [{ varyant_id, adet: 1 }])).body.siparis_id;
    await db.siparis.update({ where: { siparis_id: ikinci }, data: { odeme_tarihi: ekle(new Date(), -GUN) } });
    const r = await istek(depo, 'get', '/depo/siparisler');
    expect(r.body.map((s: { siparis_id: number }) => s.siparis_id)).toEqual([ikinci, ilk]);
    expect(r.body[0].alici).toBe('Elif S.');
  });

  it('TC-05: farklı varyantın, kayıtsız veya depoda olmayan parçanın kodu bağlanamaz', async () => {
    const [depo, o] = [await oyuncu('DEPO'), await oyuncu()];
    const m = await urun({ stok: 2 });
    const diger = await urun({ stok: 1, beden: 'S', ad: 'Yün Kazak' });
    const s = await magazaOde(o, [{ varyant_id: m.varyant_id, adet: 2 }]);
    const [k1, k2] = await db.siparisKalemi.findMany({ where: { siparis_id: s.body.siparis_id }, orderBy: { kalem_id: 'asc' } });
    const bagla = (id: number, etiket_kodu: string) => istek(depo, 'post', `/depo/kalemler/${id}/bagla`, { etiket_kodu });

    const yanlis = await bagla(k1.kalem_id, diger.kodlar[0]);
    expect(yanlis.status).toBe(400);
    expect(yanlis.body.mesaj).toBe('Yanlış parça: bu kod Yün Kazak (S / Siyah) ürününe ait.');
    expect((await bagla(k1.kalem_id, 'ZZZZZZZZZZZZ')).body.mesaj).toBe('Bu etiket kodu sistemde kayıtlı değil.');
    await bagla(k1.kalem_id, m.kodlar[0]).expect(200);
    expect((await bagla(k2.kalem_id, m.kodlar[0])).status).toBe(409);
    expect((await db.siparisKalemi.findUniqueOrThrow({ where: { kalem_id: k2.kalem_id } })).birim_id).toBeNull();
  });

  it('eksik parçayla kargoya verilemez; bağlantı geri alınabilir; kargodan sonra değiştirilemez (BR-28)', async () => {
    const [depo, o] = [await oyuncu('DEPO'), await oyuncu()];
    const m = await urun({ stok: 2 });
    const { siparis_id } = (await magazaOde(o, [{ varyant_id: m.varyant_id, adet: 2 }])).body;
    const [k1, k2] = await db.siparisKalemi.findMany({ where: { siparis_id }, orderBy: { kalem_id: 'asc' } });
    const bagla = (id: number, etiket_kodu: string) => istek(depo, 'post', `/depo/kalemler/${id}/bagla`, { etiket_kodu });
    const kargo = (no: string) => istek(depo, 'post', `/depo/siparisler/${siparis_id}/kargo`, { takip_no: no });
    await bagla(k1.kalem_id, m.kodlar[0]).expect(200);
    expect((await kargo(takipNo())).body.mesaj).toBe('Önce 1 ürüne parça bağlayın.');
    await istek(depo, 'delete', `/depo/kalemler/${k1.kalem_id}/bagla`).expect(200);
    expect((await db.urunBirimi.findUniqueOrThrow({ where: { etiket_kodu: m.kodlar[0] } })).birim_durumu).toBe('DEPODA');
    await bagla(k1.kalem_id, m.kodlar[0]).expect(200);
    await bagla(k2.kalem_id, m.kodlar[1]).expect(200);
    await kargo(takipNo()).expect(200);
    expect((await istek(depo, 'delete', `/depo/kalemler/${k1.kalem_id}/bagla`)).status).toBe(409);
  });
});

describe('teslim ve gardırop (FR-18, FR-26, NFR-24)', () => {
  async function kargodaSiparis() {
    const [depo, o] = [await oyuncu('DEPO'), await oyuncu()];
    const m = await urun({ stok: 1 });
    const { siparis_id } = (await magazaOde(o, [{ varyant_id: m.varyant_id, adet: 1 }])).body;
    const k = await db.siparisKalemi.findFirstOrThrow({ where: { siparis_id } });
    await istek(depo, 'post', `/depo/kalemler/${k.kalem_id}/bagla`, { etiket_kodu: m.kodlar[0] }).expect(200);
    const no = takipNo();
    await istek(depo, 'post', `/depo/siparisler/${siparis_id}/kargo`, { takip_no: no }).expect(200);
    return { o, depo, siparis_id, kod: m.kodlar[0], no };
  }

  it('teslim bildirimi sahipliği aktarır; tekrarı etkisizdir; yanlış anahtar reddedilir', async () => {
    const { o, siparis_id, kod, no } = await kargodaSiparis();
    expect((await teslimBildir(no, {}, 'yanlis-anahtar')).status).toBe(401);
    expect((await teslimBildir('YOK-000000')).status).toBe(404);
    expect((await teslimBildir(no, { teslim_tarihi: ekle(new Date(), GUN) })).status).toBe(400);
    expect((await teslimBildir(no, { teslim_tarihi: ekle(new Date(), -GUN) })).status).toBe(400);
    await teslimBildir(no).expect(200);
    const s = await db.siparis.findUniqueOrThrow({ where: { siparis_id } });
    expect(s.siparis_durumu).toBe('TESLIM_EDILDI');
    await teslimBildir(no).expect(200);
    expect((await db.siparis.findUniqueOrThrow({ where: { siparis_id } })).teslim_tarihi).toEqual(s.teslim_tarihi);
    expect(await db.urunBirimi.findUniqueOrThrow({ where: { etiket_kodu: kod } })).toMatchObject({ birim_durumu: 'MUSTERIDE', sahip_id: o.id });
  });

  it('TC-13: gardırop ve sipariş yanıtlarında etiket kodu yoktur', async () => {
    const { o, depo, kod, no } = await kargodaSiparis();
    await istek(depo, 'post', '/kargo-simulasyonu/teslim', { takip_no: no }).expect(200);
    const g = await istek(o, 'get', '/gardirop');
    expect(g.body).toHaveLength(1);
    expect(g.body[0]).toMatchObject({ ad: 'Klasik Trençkot', birim_durumu: 'MUSTERIDE', alis_fiyati: 1000 });
    const s = await istek(o, 'get', '/siparisler');
    for (const r of [g, s]) {
      expect(r.text).not.toContain(kod);
      expect(r.text).not.toContain('etiket_kodu');
    }
  });

  it('aynı kargo takip numarası ikinci gönderide kullanılamaz', async () => {
    const { no } = await kargodaSiparis();
    const [depo, o] = [await oyuncu('DEPO'), await oyuncu()];
    const m = await urun({ stok: 1 });
    const { siparis_id } = (await magazaOde(o, [{ varyant_id: m.varyant_id, adet: 1 }])).body;
    const k = await db.siparisKalemi.findFirstOrThrow({ where: { siparis_id } });
    await istek(depo, 'post', `/depo/kalemler/${k.kalem_id}/bagla`, { etiket_kodu: m.kodlar[0] }).expect(200);
    expect((await istek(depo, 'post', `/depo/siparisler/${siparis_id}/kargo`, { takip_no: no })).status).toBe(409);
  });

  it('cayma süresi dolan mağaza siparişi tamamlanır', async () => {
    const { siparis_id, no } = await kargodaSiparis();
    await teslimBildir(no);
    expect(await magazaSiparisleriniTamamla(ekle(new Date(), 13 * GUN))).toBe(0);
    expect(await magazaSiparisleriniTamamla(ekle(new Date(), 15 * GUN))).toBe(1);
    const s = await db.siparis.findUniqueOrThrow({ where: { siparis_id }, include: { odeme: true } });
    expect([s.siparis_durumu, s.odeme!.odeme_durumu]).toEqual(['TAMAMLANDI', 'SERBEST']);
  });
});

describe('veri modeli', () => {
  it('görselde üç FK’den tam olarak biri dolu olmalıdır (CHECK)', async () => {
    const { urun_id } = await urun();
    await expect(db.gorsel.create({ data: { dosya_yolu: 'genel/x.png' } })).rejects.toThrow();
    const o = await oyuncu();
    const b = await db.urunBirimi.create({ data: { varyant_id: 1, etiket_kodu: 'AAAAAAAAAAAA', sahip_id: o.id } });
    const i = await db.ilan.create({ data: { birim_id: b.birim_id, satici_id: o.id, durum_derecesi: 'IYI', aciklama: 'x', referans_fiyat: 1, min_fiyat: 1, max_fiyat: 1, fiyat: 1 } });
    await expect(db.gorsel.create({ data: { dosya_yolu: 'genel/x.png', urun_id, ilan_id: i.ilan_id } })).rejects.toThrow();
  });
});
