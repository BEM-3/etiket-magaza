// W3 — FR-26, BR-05, NFR-24
import { kalanGun, tarih, tl } from '../api/bicim';
import { useVeri } from '../api/istemci';
import { BagButon, Bos, Gorsel, Hata, Rozet, SayfaBasligi, Yukleniyor } from '../components/arayuz';

type Parca = {
  birim_id: number; birim_durumu: string; ad: string; beden: string; renk: string; gorsel: string | null; alis_fiyati: number | null;
  teslim_tarihi: string | null; kaynak: string | null; cayma_bitis: string | null; ilan_id: number | null;
};
const DURUM: Record<string, string> = { MUSTERIDE: 'Sende', ILANDA: 'İkinci el ilanında', SEVKIYATTA: 'Alıcıya gönderildi', IADE_SURECINDE: 'İade sürecinde' };

export default function Gardirop() {
  const { veri, hata, yenile } = useVeri<Parca[]>('/gardirop');
  if (hata) return <Hata mesaj={hata} yenile={yenile} />;
  if (!veri) return <Yukleniyor />;
  return (
    <>
      <SayfaBasligi aciklama="Mağazadan veya ikinci elden aldığınız ve size ait olan parçalar. İkinci ele çıkarırken ürünün etiketindeki kodu girmeniz istenir.">Gardırobum</SayfaBasligi>
      {veri.length === 0 && <Bos eylem={<BagButon to="/">Ürünlere göz at</BagButon>}>Gardırobunuz boş. Siparişiniz teslim edilince ürünler burada görünür.</Bos>}
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
        {veri.map((p) => (
          <li key={p.birim_id} className="flex flex-col">
            <Gorsel src={p.gorsel} alt="" className="aspect-4/5 w-full rounded-lg" />
            <div className="mt-3 flex-1 space-y-1">
              <h2 className="leading-snug font-medium">{p.ad}</h2>
              <p className="text-sm text-ikincil">{p.beden} / {p.renk}{p.alis_fiyati !== null && `, ${tl(p.alis_fiyati)}`}</p>
              <p className="text-sm text-ikincil">Teslim: {tarih(p.teslim_tarihi)}</p>
              <Rozet tur={p.birim_durumu === 'ILANDA' ? 'yesil' : p.birim_durumu === 'MUSTERIDE' ? 'notr' : 'sari'}>{DURUM[p.birim_durumu] ?? p.birim_durumu}</Rozet>
            </div>
            <div className="mt-3">
              {p.birim_durumu === 'MUSTERIDE' && <BagButon to="/ilan-ver" tur="ikincil" kucuk className="w-full">İkinci ele çıkar</BagButon>}
              {p.ilan_id && <BagButon to={`/ikinci-el/${p.ilan_id}`} tur="ikincil" kucuk className="w-full">İlanı gör</BagButon>}
              {p.cayma_bitis && p.birim_durumu === 'MUSTERIDE' && <p className="mt-2 text-sm text-ikincil">İade süren {kalanGun(p.cayma_bitis)} gün sonra doluyor; beklemeden ilan için feragat gerekir.</p>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
