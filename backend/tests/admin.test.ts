// PROJ-28–PROJ-30: kullanıcılar, parametreler, uyuşmazlık kararları, dashboard
import { beforeEach, describe, expect, it } from 'vitest';
import { kodGirilmeyenIadeleriTamamla } from '../src/jobs/isler.js';
import { odemeServisi } from '../src/services/odeme.js';
import { ekle, GUN } from '../src/services/zaman.js';
import { ADRES, app, db, ilanAc, istek, oyuncu, PNG, request, sahipliParca, satici, SIFRE, takipNo, temizle, teslimBildir, teslimEdilmisIkinciEl, urun } from './yardimci.js';

beforeEach(temizle);

describe('kullanıcı yönetimi (FR-44)', () => {
  const personel = { ad: 'Deniz', soyad: 'Demir', eposta: 'depo@test.local', telefon: '05551234567', sifre: 'Parola123' };

  it('personel hesabı açar; üye rolü bu ekrandan verilemez', async () => {
    const admin = await oyuncu('ADMIN');
    expect((await istek(admin, 'post', '/admin/personel', { ...personel, rol: 'UYE' })).status).toBe(400);
    const r = await istek(admin, 'post', '/admin/personel', { ...personel, rol: 'DEPO' });
    expect(r.status).toBe(201);
    expect(r.text).not.toContain('sifre');
    await istek(admin, 'patch', `/admin/personel/${r.body.kullanici_id}/rol`, { rol: 'KATALOG' }).expect(200);
    const g = await istek(null, 'post', '/kimlik/giris', { eposta: 'depo@test.local', sifre: 'Parola123' });
    expect(g.body.kullanici.rol).toBe('KATALOG');
  });

  it('kendi rolünü ve üyenin rolünü değiştiremez', async () => {
    const [admin, uye] = [await oyuncu('ADMIN'), await oyuncu()];
    expect((await istek(admin, 'patch', `/admin/personel/${admin.id}/rol`, { rol: 'DEPO' })).status).toBe(400);
    expect((await istek(admin, 'patch', `/admin/personel/${uye.id}/rol`, { rol: 'ADMIN' })).status).toBe(400);
  });

  it('askıya alma ilanları kaldırır, girişi engeller; askı kaldırılınca giriş açılır', async () => {
    const [admin, s] = [await oyuncu('ADMIN'), await satici()];
    const { ilan_id } = (await ilanAc(s, (await sahipliParca(s.id)).etiket_kodu, 1800)).body;
    expect((await istek(admin, 'post', `/admin/uyeler/${admin.id}/askiya-al`, { gerekce: 'deneme gerekçesi' })).status).toBe(400);
    await istek(admin, 'post', `/admin/uyeler/${s.id}/askiya-al`, { gerekce: 'Kural ihlali' }).expect(200);
    expect((await db.ilan.findUniqueOrThrow({ where: { ilan_id } })).ilan_durumu).toBe('KALDIRILDI');
    const giris = () => istek(null, 'post', '/kimlik/giris', { eposta: s.k.eposta, sifre: SIFRE });
    expect((await giris()).body.mesaj).toContain('yönetici kararıyla askıya alındı');
    await istek(admin, 'post', `/admin/uyeler/${s.id}/askiyi-kaldir`).expect(200);
    expect((await giris()).status).toBe(200);
  });
});

describe('sistem parametreleri (FR-45, NFR-22)', () => {
  it('değiştiren kişi ve tarih kaydedilir, yeni değer hemen uygulanır', async () => {
    const admin = await oyuncu('ADMIN', { ad: 'Ayşe', soyad: 'Yönetici' });
    const { varyant_id } = await urun({ fiyat: 1000, stok: 1 });
    const kargo = async () => (await istek(null, 'post', '/odeme/sepet-ozeti', { kalemler: [{ varyant_id, adet: 1 }] })).body.kargo;
    expect(await kargo()).toBe(60);
    await istek(admin, 'put', '/admin/parametreler/KARGO_UCRETSIZ_ESIK', { deger: '900' }).expect(200);
    expect(await kargo()).toBe(0);
    const p = (await istek(admin, 'get', '/admin/parametreler')).body.find((x: { kod: string }) => x.kod === 'KARGO_UCRETSIZ_ESIK');
    expect(p).toMatchObject({ deger: '900', guncelleyen: 'Ayşe Yönetici' });
    expect(p.guncelleme_tarihi).not.toBeNull();
  });

  it('geçersiz, çelişkili ve bilinmeyen parametre reddedilir', async () => {
    const admin = await oyuncu('ADMIN');
    const yaz = (kod: string, deger: string) => istek(admin, 'put', `/admin/parametreler/${kod}`, { deger });
    expect((await yaz('KOMISYON_KADEME_1_ORAN', 'abc')).status).toBe(400);
    expect((await yaz('KATSAYI_IYI_MIN', '0.8')).body.mesaj).toContain('Alt katsayı');
    expect((await yaz('OLMAYAN', '1')).status).toBe(404);
    expect((await yaz('constructor', '1')).status).toBe(404);
  });

  it('kısaltılan oturum süresi yeni belirtece yansır', async () => {
    const [admin, o] = [await oyuncu('ADMIN'), await oyuncu()];
    await istek(admin, 'put', '/admin/parametreler/OTURUM_DAKIKA', { deger: '1' }).expect(200);
    const r = await istek(null, 'post', '/kimlik/giris', { eposta: o.k.eposta, sifre: SIFRE });
    expect(new Date(r.body.bitis).getTime() - Date.now()).toBeLessThanOrEqual(60_000);
  });
});

describe('kod uyuşmazlığı kararı (FR-40, FR-41, BR-14, BR-16, BR-17)', () => {
  async function uyusmazlik() {
    const d = await teslimEdilmisIkinciEl();
    for (const n of [1, 2, 3]) await istek(d.alici, 'post', `/siparisler/${d.siparisId}/teslimat-onayi`, { etiket_kodu: `YANLISKOD00${n}` });
    const admin = await oyuncu('ADMIN', { ad: 'Ayşe', soyad: 'Yönetici' });
    const { iade_id } = await db.iadeTalebi.findFirstOrThrow({ where: { siparis_id: d.siparisId } });
    const karar = (k: string, gerekce = 'Etiket fotoğrafı incelendi.') => istek(admin, 'post', `/admin/uyusmazliklar/${iade_id}/karar`, { karar: k, gerekce });
    const durum = () => db.siparis.findUniqueOrThrow({ where: { siparis_id: d.siparisId }, include: { odeme: true, iadeler: true } });
    const birim = () => db.urunBirimi.findUniqueOrThrow({ where: { birim_id: d.parca.birim_id } });
    const uyari = async (id: number) => (await db.kullanici.findUniqueOrThrow({ where: { kullanici_id: id } })).uyari_sayisi;
    return { ...d, admin, iade_id, karar, durum, birim, uyari };
  }

  it('etiket fotoğrafı yalnızca admine açıktır', async () => {
    const u = await uyusmazlik();
    const yukle = (t: string) => request(app).post(`/api/siparisler/${u.siparisId}/etiket-fotografi`).set('Authorization', `Bearer ${t}`).attach('gorseller', PNG, 'e.png');
    expect((await yukle(u.satici.t)).status).toBe(403);
    expect((await yukle(u.alici.t)).status).toBe(201);
    const d = await istek(u.admin, 'get', `/admin/uyusmazliklar/${u.iade_id}`);
    expect(d.body).toMatchObject({ beklenen_kod: u.parca.etiket_kodu, girilen_kodlar: ['YANLISKOD001', 'YANLISKOD002', 'YANLISKOD003'] });
    const yol = `/admin/uyusmazliklar/${u.iade_id}/gorseller/${d.body.gorseller[0]}`;
    expect((await istek(u.admin, 'get', yol)).headers['content-type']).toContain('image/png');
    expect((await istek(u.alici, 'get', yol)).status).toBe(403);
    const g = await db.gorsel.findUniqueOrThrow({ where: { gorsel_id: d.body.gorseller[0] } });
    expect((await request(app).get(`/uploads/${g.dosya_yolu.replace('ozel/', '')}`)).status).toBe(404);
    expect((await request(app).get('/uploads/..%2fozel%2fx.png')).status).not.toBe(200);
  });

  it('satıcı haklı: teslimat onaylanmış sayılır ve alıcıya 1 uyarı yazılır', async () => {
    const u = await uyusmazlik();
    expect((await u.karar('SATICI', 'kısa')).status).toBe(400);
    await u.karar('SATICI').expect(200);
    const s = await u.durum();
    expect([s.siparis_durumu, s.odeme!.odeme_durumu, s.iadeler[0].iade_durumu]).toEqual(['TAMAMLANDI', 'SERBEST', 'REDDEDILDI']);
    expect(s.iadeler[0]).toMatchObject({ karar_veren_id: u.admin.id, karar_gerekcesi: 'Etiket fotoğrafı incelendi.' });
    expect((await u.birim()).sahip_id).toBe(u.alici.id);
    expect([await u.uyari(u.alici.id), await u.uyari(u.satici.id)]).toEqual([1, 0]);
    expect((await u.karar('ALICI')).status).toBe(409);
  });

  it('alıcı haklı: ürün döner, satıcı kodu doğrulayınca ödeme iade edilir ve satıcıya uyarı yazılır', async () => {
    const u = await uyusmazlik();
    await u.karar('ALICI').expect(200);
    let s = await u.durum();
    expect([s.siparis_durumu, s.odeme!.odeme_durumu, (await u.birim()).birim_durumu]).toEqual(['IADE_SURECINDE', 'EMANETTE', 'IADE_SURECINDE']);
    expect(await u.uyari(u.satici.id)).toBe(0);
    const kod = (k: string) => istek(u.satici, 'post', `/satici/iadeler/${u.iade_id}/kod`, { etiket_kodu: k });
    expect((await kod(u.parca.etiket_kodu)).status).toBe(409);
    const no = takipNo();
    expect((await istek(u.satici, 'post', `/siparisler/${u.siparisId}/iade-kargo`, { takip_no: no })).status).toBe(403);
    await istek(u.alici, 'post', `/siparisler/${u.siparisId}/iade-kargo`, { takip_no: no }).expect(200);
    await teslimBildir(no).expect(200);
    await kod(u.parca.etiket_kodu).expect(200);
    s = await u.durum();
    expect([s.siparis_durumu, s.odeme!.odeme_durumu, s.iadeler[0].iade_durumu]).toEqual(['IADE_EDILDI', 'IADE_EDILDI', 'ONAYLANDI']);
    expect(Number(s.odeme!.kesinti_tutari)).toBe(60);
    expect(await u.birim()).toMatchObject({ birim_durumu: 'MUSTERIDE', sahip_id: u.satici.id });
    expect(await u.uyari(u.satici.id)).toBe(1);
    expect(odemeServisi.iadeler).toEqual([expect.objectContaining({ tutar: 1860 })]);
  });

  it('satıcı 3 gün kod girmezse ödeme otomatik iade edilir', async () => {
    const u = await uyusmazlik();
    await u.karar('ALICI');
    const no = takipNo();
    await istek(u.alici, 'post', `/siparisler/${u.siparisId}/iade-kargo`, { takip_no: no });
    await teslimBildir(no);
    expect(await kodGirilmeyenIadeleriTamamla(ekle(new Date(), 2 * GUN))).toBe(0);
    expect(await kodGirilmeyenIadeleriTamamla(ekle(new Date(), 4 * GUN))).toBe(1);
    expect((await u.durum()).odeme!.odeme_durumu).toBe('IADE_EDILDI');
  });

  it('geri dönen ürünün kodu tutmazsa kayıt yeniden admine düşer', async () => {
    const u = await uyusmazlik();
    await u.karar('ALICI');
    const no = takipNo();
    await istek(u.alici, 'post', `/siparisler/${u.siparisId}/iade-kargo`, { takip_no: no });
    await teslimBildir(no);
    expect((await istek(u.satici, 'post', `/satici/iadeler/${u.iade_id}/kod`, { etiket_kodu: 'YANLISKOD009' })).body.kod).toBe('KOD_ESLESMEDI');
    expect((await u.durum()).iadeler[0]).toMatchObject({ iade_durumu: 'ADMIN_INCELEMESINDE', satici_kod_onayi: false });
    await u.karar('SATICI').expect(200);
    expect((await u.durum()).odeme!.odeme_durumu).toBe('SERBEST');
  });

  it('BR-17: satıcı haklı kararı alıcının üçüncü uyarısıysa hesabı askıya alınır', async () => {
    const u = await uyusmazlik();
    await db.kullanici.update({ where: { kullanici_id: u.alici.id }, data: { uyari_sayisi: 2 } });
    await u.karar('SATICI').expect(200);
    expect((await db.kullanici.findUniqueOrThrow({ where: { kullanici_id: u.alici.id } })).hesap_durumu).toBe('ASKIDA');
  });
});

describe('dashboard (FR-42)', () => {
  const deger = (b: { gostergeler: { ad: string; deger: number }[] }, ad: string) => b.gostergeler.find((g) => g.ad === ad)?.deger;

  it('admin: ciro ayrımı, komisyon, iade oranı, aylık grafik ve CSV', async () => {
    const admin = await oyuncu('ADMIN');
    const d = await teslimEdilmisIkinciEl(1800);
    let r = await istek(admin, 'get', '/dashboard');
    expect(deger(r.body, 'Mağaza cirosu')).toBe(3500);
    expect(deger(r.body, 'İkinci el cirosu')).toBe(1800);
    expect(deger(r.body, 'Komisyon geliri')).toBe(0);
    await istek(d.alici, 'post', `/siparisler/${d.siparisId}/teslimat-onayi`, { etiket_kodu: d.parca.etiket_kodu }).expect(200);
    r = await istek(admin, 'get', '/dashboard');
    expect(deger(r.body, 'Komisyon geliri')).toBe(270);
    expect(r.body.aylik).toHaveLength(13);
    const c = await istek(admin, 'get', '/dashboard/csv/aylik_ciro');
    expect(c.headers['content-type']).toContain('text/csv');
    expect(c.text.split('\r\n')[0]).toBe('﻿Ay;Mağaza (TL);İkinci el (TL);Toplam (TL)');
    expect((await istek(admin, 'get', '/dashboard/csv/olmayan')).status).toBe(404);
  });

  it('tarih aralığı uygulanır ve doğrulanır', async () => {
    const admin = await oyuncu('ADMIN');
    await teslimEdilmisIkinciEl();
    expect(deger((await istek(admin, 'get', '/dashboard?baslangic=2020-01-01&bitis=2020-02-01')).body, 'İkinci el cirosu')).toBe(0);
    expect((await istek(admin, 'get', '/dashboard?baslangic=2026-02-01&bitis=2026-01-01')).status).toBe(400);
    expect((await istek(admin, 'get', '/dashboard?baslangic=dun')).status).toBe(400);
  });

  it('katalog, depo ve üye göstergeleri', async () => {
    const [katalog, depo, o] = [await oyuncu('KATALOG'), await oyuncu('DEPO'), await oyuncu()];
    const { varyant_id } = await urun({ stok: 3, fiyat: 500 });
    await urun();
    const { body } = await istek(o, 'post', '/odeme/magaza', { kalemler: [{ varyant_id, adet: 2 }], adres: ADRES });
    await istek(o, 'post', '/odeme/sonuc', { belirtec: body.odeme_belirteci, basarili: true }).expect(201);
    const k = (await istek(katalog, 'get', '/dashboard')).body;
    expect([deger(k, 'Satışta'), deger(k, 'Stoku 5’in altındaki varyant')]).toEqual([2, 2]);
    expect(k.tablolar.azalan_stok.satirlar.map((s: unknown[]) => s[3]).sort()).toEqual([0, 1]);
    const dp = (await istek(depo, 'get', '/dashboard')).body;
    expect([deger(dp, 'Hazırlanacak sipariş'), deger(dp, 'Depodaki parça'), deger(dp, 'Stoku kalmayan varyant')]).toEqual([1, 3, 1]);

    const d = await teslimEdilmisIkinciEl(1800);
    await istek(d.alici, 'post', `/siparisler/${d.siparisId}/teslimat-onayi`, { etiket_kodu: d.parca.etiket_kodu });
    const s = (await istek(d.satici, 'get', '/dashboard')).body;
    expect([deger(s, 'Tamamlanan satış'), deger(s, 'Bekleyen hakediş'), deger(s, 'Ödenen hakediş')]).toEqual([1, 1530, 0]);
    expect((await istek(d.alici, 'get', '/dashboard')).body.tablolar.satislar.satirlar).toEqual([]);
  });
});
