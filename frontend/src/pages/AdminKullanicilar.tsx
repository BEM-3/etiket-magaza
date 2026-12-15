// W10 — FR-44
import { useState, type FormEvent } from 'react';
import { ROL_ADI, tarih } from '../api/bicim';
import { api, hataOku, useVeri, type ApiHata } from '../api/istemci';
import { useOturum } from '../auth/oturum';
import { Alan, Buton, Hata, MetinAlani, Not, Pencere, Rozet, SayfaBasligi, Secim, useMesgul, Yukleniyor } from '../components/arayuz';
import { useBildirim } from '../components/bildirim';

type Kisi = { kullanici_id: number; ad: string; soyad: string; eposta: string; rol: string; hesap_durumu: string; uyari_sayisi: number; kayit_tarihi: string };
const PERSONEL = ['KATALOG', 'DEPO', 'ADMIN'];

function YeniPersonel({ bitti }: { bitti: () => void }) {
  const [hata, setHata] = useState<ApiHata | null>(null);
  const [mesgul, calistir] = useMesgul();
  const gonder = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    void calistir(async () => {
      try {
        await api.post('/admin/personel', f);
        bitti();
      } catch (x) {
        setHata(hataOku(x));
      }
    });
  };
  return (
    <form onSubmit={gonder} className="grid gap-4 sm:grid-cols-2" noValidate autoComplete="off">
      {hata && <div className="sm:col-span-2"><Not tur="kirmizi">{hata.mesaj}</Not></div>}
      <Alan etiket="Ad" name="ad" /><Alan etiket="Soyad" name="soyad" />
      <Alan etiket="E-posta" name="eposta" type="email" /><Alan etiket="Telefon" name="telefon" type="tel" placeholder="05xx xxx xx xx" />
      <Alan etiket="Geçici şifre" name="sifre" type="password" autoComplete="new-password" ipucu="En az 8 karakter, harf ve rakam." />
      <Secim etiket="Rol" name="rol" defaultValue="DEPO">{PERSONEL.map((r) => <option key={r} value={r}>{ROL_ADI[r]}</option>)}</Secim>
      <Buton type="submit" disabled={mesgul} className="sm:col-span-2">Hesabı aç</Buton>
    </form>
  );
}

export default function AdminKullanicilar() {
  const { veri, hata, yenile } = useVeri<Kisi[]>('/admin/kullanicilar');
  const { kullanici } = useOturum();
  const [yeni, setYeni] = useState(false);
  const [askiya, setAskiya] = useState<Kisi | null>(null);
  const [gerekce, setGerekce] = useState('');
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();
  if (hata && !veri) return <Hata mesaj={hata} yenile={yenile} />;
  if (!veri) return <Yukleniyor />;
  const yap = (is: () => Promise<unknown>, mesaj: string) => calistir(async () => {
    try {
      await is();
      bildirim.basari(mesaj);
      setAskiya(null);
      setGerekce('');
    } catch (e) {
      bildirim.hata(e);
    }
    yenile();
  });

  const tablo = (baslik: string, kisiler: Kisi[], personel: boolean) => (
    <section className="mb-8">
      <h2 className="mb-3 text-xl font-semibold">{baslik} ({kisiler.length})</h2>
      <div className="overflow-x-auto rounded-lg border bg-yuzey">
        <table className="tablo">
          <thead><tr><th>Ad soyad</th><th>E-posta</th><th>Kayıt</th>{personel ? <th>Rol</th> : <><th>Uyarı</th><th>Durum</th><th><span className="sr-only">İşlem</span></th></>}</tr></thead>
          <tbody>
            {kisiler.map((k) => (
              <tr key={k.kullanici_id}>
                <td className="font-medium">{k.ad} {k.soyad}</td><td>{k.eposta}</td><td>{tarih(k.kayit_tarihi)}</td>
                {personel ? (
                  <td>
                    <select className="girdi w-52!" aria-label={`${k.ad} ${k.soyad} rolü`} value={k.rol} disabled={k.kullanici_id === kullanici?.kullanici_id || mesgul} onChange={(e) => yap(() => api.patch(`/admin/personel/${k.kullanici_id}/rol`, { rol: e.target.value }), 'Rol güncellendi.')}>
                      {PERSONEL.map((r) => <option key={r} value={r}>{ROL_ADI[r]}</option>)}
                    </select>
                  </td>
                ) : (
                  <>
                    <td className="tabular-nums">{k.uyari_sayisi}</td>
                    <td><Rozet tur={k.hesap_durumu === 'AKTIF' ? 'yesil' : 'kirmizi'}>{k.hesap_durumu === 'AKTIF' ? 'Aktif' : k.hesap_durumu === 'ASKIDA' ? 'Askıda' : 'Silindi'}</Rozet></td>
                    <td className="text-right">
                      {k.hesap_durumu === 'AKTIF' && <Buton tur="tehlike" kucuk onClick={() => setAskiya(k)}>Askıya al</Buton>}
                      {k.hesap_durumu === 'ASKIDA' && <Buton tur="ikincil" kucuk disabled={mesgul} onClick={() => yap(() => api.post(`/admin/uyeler/${k.kullanici_id}/askiyi-kaldir`), 'Askı kaldırıldı.')}>Askıyı kaldır</Buton>}
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <>
      <SayfaBasligi sag={<Buton onClick={() => setYeni(true)}>Personel hesabı aç</Buton>}>Kullanıcılar</SayfaBasligi>
      {tablo('Personel', veri.filter((k) => k.rol !== 'UYE'), true)}
      {tablo('Üyeler', veri.filter((k) => k.rol === 'UYE'), false)}
      <Pencere acik={yeni} kapat={() => setYeni(false)} baslik="Personel hesabı aç"><YeniPersonel bitti={() => { setYeni(false); bildirim.basari('Personel hesabı açıldı.'); yenile(); }} /></Pencere>
      <Pencere acik={askiya !== null} kapat={() => setAskiya(null)} baslik="Hesabı askıya al">
        <p className="mb-4">{askiya?.ad} {askiya?.soyad} giriş yapamayacak ve yayındaki ilanları kaldırılacak.</p>
        <MetinAlani etiket="Gerekçe" value={gerekce} onChange={(e) => setGerekce(e.target.value)} maxLength={500} ipucu="Üyeye e-postayla iletilir." />
        <Buton tur="tehlike" className="mt-4" disabled={mesgul || gerekce.trim().length < 5} onClick={() => yap(() => api.post(`/admin/uyeler/${askiya!.kullanici_id}/askiya-al`, { gerekce }), 'Hesap askıya alındı.')}>Askıya al</Buton>
      </Pencere>
    </>
  );
}
