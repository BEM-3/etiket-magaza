// W5 — FR-25, FR-34–FR-36, BR-10–BR-12, BR-14
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { kalanGun, SIPARIS_DURUMU, tarih, tl } from '../api/bicim';
import { api, hataOku, useVeri } from '../api/istemci';
import { BagButon, Bos, Buton, Gorsel, Hata, KodAlani, kodTamam, Not, Rozet, SayfaBasligi, useMesgul, Yukleniyor } from '../components/arayuz';
import { useBildirim } from '../components/bildirim';

type Siparis = {
  siparis_id: number; siparis_tipi: 'MAGAZA' | 'IKINCI_EL'; siparis_durumu: string; kargo_takip_no: string | null;
  odeme_tarihi: string; kargo_tarihi: string | null; teslim_tarihi: string | null; onay_tarihi: string | null;
  satici: string | null; kalan_deneme: number; otomatik_onay: string | null;
  odeme: { tutar: number; kargo_ucreti: number; odeme_durumu: string };
  uyusmazlik: { iade_durumu: string; karar_gerekcesi: string | null; iade_kargo_takip_no: string | null; urun_teslim_tarihi: string | null; fotograf_sayisi: number; iade_tutari: number | null } | null;
  kalemler: { kalem_id: number; urun_id: number; ilan_id: number | null; ad: string; beden: string; renk: string; birim_fiyat: number; gorsel: string | null }[];
};

function Adimlar({ s }: { s: Siparis }) {
  if (['IPTAL', 'IADE_EDILDI', 'IADE_SURECINDE'].includes(s.siparis_durumu)) {
    return <Rozet tur={s.siparis_durumu === 'IADE_SURECINDE' ? 'sari' : 'kirmizi'}>{SIPARIS_DURUMU[s.siparis_durumu]}</Rozet>;
  }
  const adimlar: [string, string | null][] = [
    [s.siparis_tipi === 'MAGAZA' ? 'Hazırlanıyor' : 'Ödendi', s.odeme_tarihi], ['Kargoda', s.kargo_tarihi], ['Teslim edildi', s.teslim_tarihi], ['Tamamlandı', s.onay_tarihi],
  ];
  const aktif = ['ODENDI', 'KARGODA', 'TESLIM_EDILDI', 'TAMAMLANDI'].indexOf(s.siparis_durumu);
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {adimlar.map(([ad, t], i) => (
        <li key={ad} aria-current={i === aktif ? 'step' : undefined} className={`border-t-2 pt-2 text-sm ${i <= aktif ? 'border-murekkep' : 'border-cizgi text-ikincil'}`}>
          <span className={i === aktif ? 'font-semibold' : ''}>{ad}</span>
          {i <= aktif && t && <span className="block text-ikincil">{tarih(t)}</span>}
        </li>
      ))}
    </ol>
  );
}

function TeslimatOnayi({ s, bitti }: { s: Siparis; bitti: () => void }) {
  const [kod, setKod] = useState('');
  const [hata, setHata] = useState('');
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();
  const gonder = (e: FormEvent) => {
    e.preventDefault();
    void calistir(async () => {
      try {
        const { data } = await api.post(`/siparisler/${s.siparis_id}/teslimat-onayi`, { etiket_kodu: kod });
        bildirim.basari(data.mesaj);
        bitti();
      } catch (x) {
        setHata(hataOku(x).mesaj);
        setKod('');
        bitti();
      }
    });
  };
  return (
    <form onSubmit={gonder} className="dikisli mt-4 p-4">
      <p className="font-semibold">Ürünü teslim aldınız mı? Etiketteki kodu girin.</p>
      <p className="mb-3 text-sm text-ikincil">Kod eşleşince ödemeniz satıcıya geçer ve ürün gardırobunuza eklenir.</p>
      <div className="flex flex-wrap items-end gap-3">
        <KodAlani deger={kod} degistir={setKod} gizliEtiket className="w-56" />
        <Buton type="submit" disabled={mesgul || !kodTamam(kod)}>Teslimatı onayla</Buton>
        <p className="py-2 text-sm text-ikincil">Kalan deneme hakkı: {s.kalan_deneme}{s.otomatik_onay && `, otomatik onaya ${kalanGun(s.otomatik_onay)} gün`}</p>
      </div>
      {hata && <p className="mt-2 text-sm text-hata" role="alert">{hata}</p>}
    </form>
  );
}

export default function Siparislerim() {
  const { veri, hata, yenile } = useVeri<Siparis[]>('/siparisler');
  if (hata && !veri) return <Hata mesaj={hata} yenile={yenile} />;
  if (!veri) return <Yukleniyor />;
  return (
    <>
      <SayfaBasligi>Siparişlerim</SayfaBasligi>
      {veri.length === 0 && <Bos eylem={<BagButon to="/">Ürünlere göz at</BagButon>}>Henüz siparişiniz yok.</Bos>}
      <div className="space-y-5">
        {veri.map((s) => (
          <article key={s.siparis_id} className="rounded-lg border bg-yuzey p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold">Sipariş #{s.siparis_id} <span className="font-sans font-normal text-ikincil">{s.siparis_tipi === 'MAGAZA' ? 'Mağaza' : `İkinci el, satıcı: ${s.satici}`}</span></h2>
              <p className="font-semibold tabular-nums">{tl(s.odeme.tutar + s.odeme.kargo_ucreti)} <span className="text-sm font-normal text-ikincil">{s.odeme.kargo_ucreti ? `(${tl(s.odeme.kargo_ucreti)} kargo dahil)` : '(kargo ücretsiz)'}</span></p>
            </div>
            <Adimlar s={s} />
            <ul className="mt-4 space-y-3">
              {s.kalemler.map((k) => (
                <li key={k.kalem_id} className="flex items-center gap-3">
                  <Gorsel src={k.gorsel} alt="" className="h-16 w-13 rounded" />
                  <div className="flex-1"><Link to={k.ilan_id ? `/ikinci-el/${k.ilan_id}` : `/urun/${k.urun_id}`} className="hover:underline">{k.ad}</Link><p className="text-sm text-ikincil">{k.beden} / {k.renk}</p></div>
                  <span className="tabular-nums">{tl(k.birim_fiyat)}</span>
                </li>
              ))}
            </ul>
            {s.kargo_takip_no && <p className="mt-3 text-sm text-ikincil">Kargo takip no: <span className="font-mono">{s.kargo_takip_no}</span></p>}
            {s.siparis_durumu === 'IPTAL' && <div className="mt-4"><Not tur="notr">Satıcı ürünü süresinde kargoya vermediği için sipariş iptal edildi ve ödemeniz iade edildi.</Not></div>}
            {s.siparis_tipi === 'IKINCI_EL' && s.siparis_durumu === 'TESLIM_EDILDI' && <TeslimatOnayi s={s} bitti={yenile} />}
          </article>
        ))}
      </div>
    </>
  );
}
