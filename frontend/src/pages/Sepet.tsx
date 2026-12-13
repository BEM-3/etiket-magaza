// FR-20, BR-21, BR-25, BR-26
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { tl } from '../api/bicim';
import { api, hataOku } from '../api/istemci';
import { useOturum } from '../auth/oturum';
import { BagButon, Bos, Buton, Gorsel, Hata, Kutu, MetinAlani, SayfaBasligi, useMesgul, Yukleniyor } from '../components/arayuz';
import { useBildirim } from '../components/bildirim';
import { useSepet } from '../components/sepet';

type SepetOzeti = {
  satirlar: { varyant_id: number; urun_id: number | null; adet: number; ad: string; beden: string; renk: string; gorsel: string | null; stok: number; birim_fiyat: number; sorun: string | null }[];
  tutar: number; kargo: number; toplam: number; ucretsiz_esik: number;
};

export default function Sepet() {
  const { kalemler, adetAyarla, cikar } = useSepet();
  const { kullanici } = useOturum();
  const git = useNavigate();
  const bildirim = useBildirim();
  const [ozet, setOzet] = useState<SepetOzeti | null>(null);
  const [hata, setHata] = useState('');
  const [mesgul, calistir] = useMesgul();

  useEffect(() => {
    if (kalemler.length === 0) return;
    const iptal = new AbortController();
    api.post<SepetOzeti>('/odeme/sepet-ozeti', { kalemler }, { signal: iptal.signal })
      .then((r) => { setOzet(r.data); setHata(''); })
      .catch((e) => !iptal.signal.aborted && setHata(hataOku(e).mesaj));
    return () => iptal.abort();
  }, [kalemler]);

  if (kalemler.length === 0) {
    return <><SayfaBasligi>Sepet</SayfaBasligi><Bos eylem={<BagButon to="/">Ürünlere göz at</BagButon>}>Sepetiniz boş. İkinci el ilanlar sepete eklenmez; ilan sayfasından doğrudan satın alınır.</Bos></>;
  }
  if (hata) return <Hata mesaj={hata} />;
  if (!ozet) return <Yukleniyor />;

  const satirlar = ozet.satirlar.filter((s) => kalemler.some((k) => k.varyant_id === s.varyant_id));
  const sorunVar = satirlar.some((s) => s.sorun);

  const odemeyeGec = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const adres = String(new FormData(e.currentTarget).get('adres') ?? '');
    void calistir(async () => {
      try {
        const { data } = await api.post('/odeme/magaza', { kalemler, adres });
        sessionStorage.setItem('etiket-odeme', data.odeme_belirteci);
        git('/odeme');
      } catch (x) {
        bildirim.hata(x);
      }
    });
  };

  return (
    <>
      <SayfaBasligi>Sepet</SayfaBasligi>
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
        <ul className="divide-y rounded-lg border bg-yuzey">
          {satirlar.map((s) => (
            <li key={s.varyant_id} className="flex gap-4 p-4">
              <Gorsel src={s.gorsel} alt="" className="h-28 w-22 shrink-0 rounded-md" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.urun_id ? <Link to={`/urun/${s.urun_id}`} className="hover:underline">{s.ad}</Link> : s.ad}</p>
                <p className="text-sm text-ikincil">{s.beden} / {s.renk}</p>
                {s.sorun && <p className="mt-1 text-sm text-hata">{s.sorun}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center rounded-md border" role="group" aria-label={`${s.ad} adedi`}>
                    <button className="h-10 w-10" onClick={() => adetAyarla(s.varyant_id, s.adet - 1)} disabled={s.adet <= 1} aria-label="Azalt">−</button>
                    <span className="w-8 text-center tabular-nums">{s.adet}</span>
                    <button className="h-10 w-10" onClick={() => adetAyarla(s.varyant_id, s.adet + 1)} disabled={Boolean(s.sorun)} aria-label="Artır">+</button>
                  </div>
                  <Buton tur="sade" kucuk onClick={() => cikar(s.varyant_id)}>Çıkar</Buton>
                </div>
              </div>
              <p className="font-semibold whitespace-nowrap tabular-nums">{tl(s.birim_fiyat * s.adet)}</p>
            </li>
          ))}
        </ul>

        <Kutu baslik="Sipariş özeti">
          <dl className="space-y-2">
            <div className="flex justify-between"><dt>Ürün toplamı</dt><dd className="tabular-nums">{tl(ozet.tutar)}</dd></div>
            <div className="flex justify-between"><dt>Kargo</dt><dd className="tabular-nums">{ozet.kargo ? tl(ozet.kargo) : 'Ücretsiz'}</dd></div>
            <div className="flex justify-between border-t pt-2 text-lg font-semibold"><dt>Toplam</dt><dd className="tabular-nums">{tl(ozet.toplam)}</dd></div>
          </dl>
          {ozet.kargo > 0 && <p className="mt-2 text-sm text-ikincil">{tl(ozet.ucretsiz_esik - ozet.tutar)} daha ekleyin, kargo ücretsiz olsun.</p>}
          <form onSubmit={odemeyeGec} className="mt-5 space-y-4">
            {kullanici?.rol === 'UYE' ? (
              <>
                <MetinAlani etiket="Teslimat adresi" name="adres" required minLength={15} maxLength={500} autoComplete="street-address" placeholder="Mahalle, sokak, no, ilçe / il" />
                <Buton type="submit" className="w-full" disabled={mesgul || sorunVar}>Ödemeye geç</Buton>
                {sorunVar && <p className="text-sm text-hata">Devam etmek için işaretli ürünleri düzeltin veya çıkarın.</p>}
              </>
            ) : kullanici ? <p className="text-sm text-ikincil">Personel hesaplarıyla sipariş verilemez.</p> : (
              <Buton className="w-full" onClick={() => git('/giris', { state: { donus: '/sepet' } })}>Giriş yapıp devam et</Buton>
            )}
          </form>
        </Kutu>
      </div>
    </>
  );
}
