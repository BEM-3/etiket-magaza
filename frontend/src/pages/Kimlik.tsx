import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { api, hataOku, type ApiHata, type Oturum } from '../api/istemci';
import { ANA_SAYFA, useOturum } from '../auth/oturum';
import { Alan, Buton, Not, SayfaBasligi, useMesgul } from '../components/arayuz';

type Konum = { mesaj?: string; donus?: string } | null;

/** Dönüş adresi yalnızca site içi yol olabilir ve o rolün görebileceği bir sayfaysa kullanılır. */
const donusAdresi = (o: Oturum, donus?: string) =>
  o.kullanici.rol === 'UYE' && donus && /^\/(?![/\\])/.test(donus) ? donus : ANA_SAYFA[o.kullanici.rol];

export function Giris() {
  const { kullanici, girisYap } = useOturum();
  const konum = useLocation().state as Konum;
  const git = useNavigate();
  const [hata, setHata] = useState('');
  const [mesgul, calistir] = useMesgul();
  if (kullanici && !mesgul) return <Navigate to={ANA_SAYFA[kullanici.rol]} replace />;

  const gonder = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    void calistir(async () => {
      setHata('');
      try {
        const { data } = await api.post<Oturum>('/kimlik/giris', f);
        girisYap(data);
        git(donusAdresi(data, konum?.donus), { replace: true });
      } catch (x) {
        setHata(hataOku(x).mesaj);
      }
    });
  };

  return (
    <div className="mx-auto max-w-sm">
      <SayfaBasligi>Giriş yap</SayfaBasligi>
      {konum?.mesaj && !hata && <div className="mb-4"><Not>{konum.mesaj}</Not></div>}
      <form onSubmit={gonder} className="space-y-4" noValidate>
        {hata && <Not tur="kirmizi">{hata}</Not>}
        <Alan etiket="E-posta" name="eposta" type="email" autoComplete="email" required autoFocus />
        <Alan etiket="Şifre" name="sifre" type="password" autoComplete="current-password" required />
        <Buton type="submit" disabled={mesgul} className="w-full">{mesgul ? 'Giriş yapılıyor…' : 'Giriş yap'}</Buton>
      </form>
      <p className="mt-6 text-ikincil">Hesabınız yok mu? <Link to="/kayit" state={konum} className="text-dikis underline underline-offset-4">Üye olun</Link></p>
    </div>
  );
}

export function Kayit() {
  const { kullanici, girisYap } = useOturum();
  const konum = useLocation().state as Konum;
  const git = useNavigate();
  const [hata, setHata] = useState<ApiHata | null>(null);
  const [mesgul, calistir] = useMesgul();
  if (kullanici && !mesgul) return <Navigate to={ANA_SAYFA[kullanici.rol]} replace />;

  const gonder = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    void calistir(async () => {
      setHata(null);
      try {
        const { data } = await api.post<Oturum>('/kimlik/kayit', { ...f, kvkk_onay: f.kvkk_onay === 'on' });
        girisYap(data);
        git(donusAdresi(data, konum?.donus), { replace: true });
      } catch (x) {
        setHata(hataOku(x));
      }
    });
  };
  const alanHatasi = (ad: string) => (hata?.alan === ad ? hata.mesaj : undefined);

  return (
    <div className="mx-auto max-w-lg">
      <SayfaBasligi>Üye ol</SayfaBasligi>
      <form onSubmit={gonder} className="grid gap-4 sm:grid-cols-2" noValidate>
        {hata && !['ad', 'soyad', 'eposta', 'telefon', 'sifre', 'kvkk_onay'].includes(hata.alan ?? '') && <div className="sm:col-span-2"><Not tur="kirmizi">{hata.mesaj}</Not></div>}
        <Alan etiket="Ad" name="ad" autoComplete="given-name" hata={alanHatasi('ad')} />
        <Alan etiket="Soyad" name="soyad" autoComplete="family-name" hata={alanHatasi('soyad')} />
        <Alan etiket="E-posta" name="eposta" type="email" autoComplete="email" hata={alanHatasi('eposta')} />
        <Alan etiket="Telefon" name="telefon" type="tel" autoComplete="tel" placeholder="05xx xxx xx xx" hata={alanHatasi('telefon')} />
        <Alan className="sm:col-span-2" etiket="Şifre" name="sifre" type="password" autoComplete="new-password" ipucu="En az 8 karakter, en az bir harf ve bir rakam." hata={alanHatasi('sifre')} />
        <div className="sm:col-span-2">
          <details className="rounded-md border bg-yuzey px-4 py-3 text-sm">
            <summary className="font-medium">KVKK aydınlatma metni</summary>
            <p className="mt-2 text-ikincil">
              Ad, soyad, e-posta ve telefon bilgileriniz üyelik ve sipariş süreçleri için; satıcı olursanız IBAN ve TC kimlik numaranız
              hakediş ödemesi için şifrelenerek işlenir. Alıcı ve satıcılar birbirinin yalnızca adını ve soyadının baş harfini görür.
              Bu metin ders projesi için hazırlanmış bir örnektir.
            </p>
          </details>
          <label className="mt-3 flex items-start gap-3">
            <input type="checkbox" name="kvkk_onay" className="mt-1 h-4 w-4 accent-dikis" />
            <span>KVKK aydınlatma metnini okudum ve onaylıyorum.</span>
          </label>
          {alanHatasi('kvkk_onay') && <p className="mt-1 text-sm text-hata">{alanHatasi('kvkk_onay')}</p>}
        </div>
        <Buton type="submit" disabled={mesgul} className="sm:col-span-2">{mesgul ? 'Kaydediliyor…' : 'Üye ol'}</Buton>
      </form>
      <p className="mt-6 text-ikincil">Zaten üye misiniz? <Link to="/giris" state={konum} className="text-dikis underline underline-offset-4">Giriş yapın</Link></p>
    </div>
  );
}
