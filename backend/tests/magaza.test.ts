// Akış 1: katalog → stok → sipariş → depo → teslim → gardırop
import { beforeEach, describe, expect, it } from 'vitest';
import { db, istek, temizle, urun } from './yardimci.js';

beforeEach(temizle);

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
