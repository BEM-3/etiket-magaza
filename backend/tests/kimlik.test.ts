// PROJ-13, PROJ-31 — TC-01–TC-04 ve oturum
import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, istek, oyuncu, SIFRE, temizle } from './yardimci.js';

beforeEach(temizle);

const kayit = (ek: object = {}) => ({
  ad: 'Ayşe', soyad: 'Yılmaz', eposta: 'ayse@test.local', telefon: '0555 123 45 67', sifre: 'Parola123', kvkk_onay: true, ...ek,
});

describe('kayıt (FR-01, NFR-05, NFR-13)', () => {
  it('üye oluşturur; şifre bcrypt ile, KVKK onay tarihi saklanır; rol her zaman UYE olur', async () => {
    const r = await istek(null, 'post', '/kimlik/kayit', kayit({ rol: 'ADMIN' }));
    expect(r.status).toBe(201);
    expect(r.body.kullanici.rol).toBe('UYE');
    expect(JSON.stringify(r.body)).not.toContain('hash');
    const k = await db.kullanici.findUniqueOrThrow({ where: { eposta: 'ayse@test.local' } });
    expect(k.sifre_hash).toMatch(/^\$2[aby]\$1\d\$/);
    expect(k.kvkk_onay_tarihi).toBeInstanceOf(Date);
    expect(k.telefon).toBe('+905551234567');
  });

  it('TC-01: aynı e-posta (büyük harfle bile) ikinci kez reddedilir', async () => {
    await istek(null, 'post', '/kimlik/kayit', kayit()).expect(201);
    const r = await istek(null, 'post', '/kimlik/kayit', kayit({ eposta: 'AYSE@test.local' }));
    expect(r.status).toBe(409);
    expect(r.body.mesaj).toBe('Bu e-posta adresiyle kayıtlı bir hesap zaten var.');
  });

  it('TC-02: rakam içermeyen şifre reddedilir', async () => {
    const r = await istek(null, 'post', '/kimlik/kayit', kayit({ sifre: 'abcdefgh' }));
    expect(r.status).toBe(400);
    expect(r.body.mesaj).toBe('Şifre en az bir rakam içermelidir.');
  });

  it.each([
    [{ sifre: 'a1' }, 'Şifre en az 8 karakter olmalıdır.'],
    [{ sifre: '12345678' }, 'Şifre en az bir harf içermelidir.'],
    [{ kvkk_onay: false }, 'Üye olmak için KVKK aydınlatma metnini onaylamalısınız.'],
    [{ eposta: 'yanlis' }, 'Geçerli bir e-posta adresi girin.'],
    [{ telefon: '123' }, 'Telefonu 05xx xxx xx xx biçiminde girin.'],
    [{ ad: '' }, 'Ad en az 2 karakter olmalıdır.'],
  ])('geçersiz veri reddedilir: %o', async (ek, mesaj) => {
    const r = await istek(null, 'post', '/kimlik/kayit', kayit(ek));
    expect(r.status).toBe(400);
    expect(r.body.mesaj).toBe(mesaj);
  });
});

describe('giriş (FR-03, FR-06, NFR-06, NFR-07)', () => {
  it('doğru bilgilerle 30 dakikalık belirteç verir', async () => {
    const o = await oyuncu();
    const r = await istek(null, 'post', '/kimlik/giris', { eposta: o.k.eposta, sifre: SIFRE });
    expect(r.status).toBe(200);
    const { exp, iat } = jwt.decode(r.body.belirtec) as { exp: number; iat: number };
    expect(exp - iat).toBe(30 * 60);
    expect((await istek({ ...o, t: r.body.belirtec }, 'get', '/kimlik/ben')).body.kullanici.eposta).toBe(o.k.eposta);
  });

  it('TC-04: 5 hatalı girişte hesap 15 dakika kilitlenir, doğru şifre de kabul edilmez', async () => {
    const o = await oyuncu();
    const dene = (sifre: string) => istek(null, 'post', '/kimlik/giris', { eposta: o.k.eposta, sifre });
    for (let i = 0; i < 4; i++) expect((await dene('yanlis123')).status).toBe(401);
    expect((await dene('yanlis123')).status).toBe(423);
    const r = await dene(SIFRE);
    expect(r.status).toBe(423);
    expect(r.body.mesaj).toContain('15 dakika');
    await db.kullanici.update({ where: { kullanici_id: o.id }, data: { giris_kilit_bitis: new Date(Date.now() - 1000) } });
    expect((await dene(SIFRE)).status).toBe(200);
  });

  it('eşzamanlı 12 hatalı deneme kilidi aşamaz', async () => {
    const o = await oyuncu();
    const r = await Promise.all(Array.from({ length: 12 }, () => istek(null, 'post', '/kimlik/giris', { eposta: o.k.eposta, sifre: 'yanlis123' })));
    expect(r.filter((x) => x.status === 401)).toHaveLength(4);
    expect(r.filter((x) => x.status === 423)).toHaveLength(8);
  });

  it('başarılı giriş hatalı sayacı sıfırlar; kayıtsız e-posta aynı mesajı verir', async () => {
    const o = await oyuncu();
    const dene = (eposta: string, sifre: string) => istek(null, 'post', '/kimlik/giris', { eposta, sifre });
    for (let i = 0; i < 4; i++) await dene(o.k.eposta, 'yanlis123');
    expect((await dene(o.k.eposta, SIFRE)).status).toBe(200);
    const a = await dene(o.k.eposta, 'yanlis123');
    const b = await dene('yok@test.local', 'yanlis123');
    expect([a.status, a.body.mesaj]).toEqual([b.status, b.body.mesaj]);
  });

  it('askıdaki hesap giremez ve nedenini görür; açık oturumu da düşer', async () => {
    const o = await oyuncu();
    await db.kullanici.update({ where: { kullanici_id: o.id }, data: { hesap_durumu: 'ASKIDA', uyari_sayisi: 3 } });
    const r = await istek(null, 'post', '/kimlik/giris', { eposta: o.k.eposta, sifre: SIFRE });
    expect(r.status).toBe(403);
    expect(r.body.mesaj).toContain('3 uyarıya ulaştığı için askıya alındı');
    expect((await istek(o, 'get', '/kimlik/ben')).status).toBe(403);
  });

  it('süresi dolmuş veya başka amaçla üretilmiş belirteç 401 alır', async () => {
    const o = await oyuncu();
    const gizli = process.env.JWT_GIZLI!;
    const eski = jwt.sign({}, gizli, { subject: String(o.id), audience: 'oturum', expiresIn: -1 });
    const ilan = jwt.sign({}, gizli, { subject: String(o.id), audience: 'ilan', expiresIn: 60 });
    for (const t of [eski, ilan, 'bozuk']) {
      const r = await istek({ ...o, t }, 'get', '/kimlik/ben');
      expect(r.status).toBe(401);
      expect(r.body.mesaj).toBe('Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.');
    }
    expect((await istek(null, 'get', '/kimlik/ben')).status).toBe(401);
  });
});

describe('yetki matrisi (FR-05, SRS 3.2)', () => {
  it('TC-03: üye admin ucuna 403 alır', async () => {
    const r = await istek(await oyuncu(), 'get', '/admin/kullanicilar');
    expect(r.status).toBe(403);
    expect(r.body.mesaj).toBe('Bu işlem için yetkiniz yok.');
  });

  it('her rol yalnızca kendi modülüne erişir', async () => {
    const roller = { UYE: await oyuncu('UYE'), KATALOG: await oyuncu('KATALOG'), DEPO: await oyuncu('DEPO'), ADMIN: await oyuncu('ADMIN') };
    const uclar = {
      '/siparisler': ['UYE'], '/gardirop': ['UYE'], '/satici/panel': ['UYE'],
      '/katalog/urunler': ['KATALOG'],
      '/depo/siparisler': ['DEPO'], '/kargo-simulasyonu/yoldakiler': ['DEPO'],
      '/admin/kullanicilar': ['ADMIN'], '/admin/parametreler': ['ADMIN'], '/admin/uyusmazliklar': ['ADMIN'],
      '/dashboard': ['UYE', 'KATALOG', 'DEPO', 'ADMIN'],
    };
    for (const [uc, izinli] of Object.entries(uclar)) {
      expect((await istek(null, 'get', uc)).status, `${uc} girişsiz`).toBe(401);
      for (const [rol, o] of Object.entries(roller)) {
        expect((await istek(o, 'get', uc)).status, `${uc} ${rol}`).toBe(izinli.includes(rol) ? 200 : 403);
      }
    }
  });
});
