// FR-21–FR-23, NFR-10: harici ödeme servisini taklit eden sayfa (kart bilgisi istenmez)
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { tl } from '../api/bicim';
import { api, hataOku } from '../api/istemci';
import { BagButon, Buton, Gorsel, Kutu, MetinAlani, Not, SayfaBasligi, useMesgul, Yukleniyor } from '../components/arayuz';
import { useBildirim } from '../components/bildirim';
import { useSepet } from '../components/sepet';

type OdemeOzeti =
  | { tip: 'MAGAZA'; tutar: number; kargo: number; adet: number }
  | { tip: 'IKINCI_EL'; tutar: number; kargo: number; ilan_id: number; ad: string; beden: string; renk: string; gorsel: string | null; rezerve_bitis: string };

function GeriSayim({ bitis, dolunca }: { bitis: string; dolunca: () => void }) {
  const hesapla = () => Math.max(0, Math.floor((new Date(bitis).getTime() - Date.now()) / 1000));
  const [kalan, setKalan] = useState(hesapla);
  useEffect(() => {
    const z = setInterval(() => setKalan(hesapla()), 1000);
    return () => clearInterval(z);
  });
  useEffect(() => { if (kalan === 0) dolunca(); }, [kalan === 0]);
  return <strong className="tabular-nums">{Math.floor(kalan / 60)}:{String(kalan % 60).padStart(2, '0')}</strong>;
}

export default function Odeme() {
  const [belirtec] = useState(() => sessionStorage.getItem('etiket-odeme'));
  const [ozet, setOzet] = useState<OdemeOzeti | null>(null);
  const [hata, setHata] = useState(belirtec ? '' : 'Açık bir ödeme bulunamadı.');
  const [adres, setAdres] = useState('');
  const [doldu, setDoldu] = useState(false);
  const { bosalt } = useSepet();
  const git = useNavigate();
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();

  useEffect(() => {
    if (belirtec) api.post('/odeme/ozet', { belirtec }).then((r) => setOzet(r.data)).catch((e) => setHata(hataOku(e).mesaj));
  }, [belirtec]);

  if (hata) return <div className="mx-auto max-w-md space-y-4"><SayfaBasligi>Ödeme</SayfaBasligi><Not tur="kirmizi">{hata}</Not><BagButon to="/" tur="ikincil">Alışverişe dön</BagButon></div>;
  if (!ozet) return <Yukleniyor />;

  const gonder = (basarili: boolean) => calistir(async () => {
    try {
      await api.post('/odeme/sonuc', { belirtec, basarili, adres: ozet.tip === 'IKINCI_EL' ? adres : undefined });
      sessionStorage.removeItem('etiket-odeme');
      if (ozet.tip === 'MAGAZA') bosalt();
      bildirim.basari('Ödemeniz emanete alındı ve siparişiniz oluşturuldu.');
      git('/siparislerim', { replace: true });
    } catch (e) {
      const h = hataOku(e);
      if (h.kod === 'DOGRULAMA') return bildirim.hata(e);
      if (ozet.tip === 'MAGAZA' && h.kod === 'ODEME_BASARISIZ') return bildirim.hata(`${h.mesaj} Tekrar deneyebilirsiniz.`);
      sessionStorage.removeItem('etiket-odeme');
      setHata(h.mesaj);
    }
  });

  const ikinciEl = ozet.tip === 'IKINCI_EL';
  const adresEksik = ikinciEl && adres.trim().length < 15;

  return (
    <div className="mx-auto max-w-lg">
      <SayfaBasligi aciklama="Harici ödeme servisini taklit eden demo sayfası. Kart bilgisi istenmez ve tahsilat yapılmaz.">Ödeme</SayfaBasligi>
      <Kutu>
        {ikinciEl && (
          <>
            <div className="mb-4 flex gap-4">
              <Gorsel src={ozet.gorsel} alt="" className="h-24 w-20 rounded-md" />
              <div><p className="font-medium">{ozet.ad}</p><p className="text-sm text-ikincil">{ozet.beden} / {ozet.renk}</p></div>
            </div>
            <div className="mb-4">
              {doldu ? <Not tur="kirmizi">Rezervasyon süresi doldu. İlan yeniden satışa açıldı.</Not> : <Not>Bu ilan sizin için ayrıldı. Kalan süre: <GeriSayim bitis={ozet.rezerve_bitis} dolunca={() => setDoldu(true)} /></Not>}
            </div>
          </>
        )}
        <dl className="space-y-2">
          <div className="flex justify-between"><dt>{ikinciEl ? 'Ürün' : `${ozet.adet} ürün`}</dt><dd className="tabular-nums">{tl(ozet.tutar)}</dd></div>
          <div className="flex justify-between"><dt>Kargo</dt><dd className="tabular-nums">{ozet.kargo ? tl(ozet.kargo) : 'Ücretsiz'}</dd></div>
          <div className="flex justify-between border-t pt-2 text-lg font-semibold"><dt>Ödenecek tutar</dt><dd className="tabular-nums">{tl(ozet.tutar + ozet.kargo)}</dd></div>
        </dl>
        {ikinciEl && <MetinAlani className="mt-5" etiket="Teslimat adresi" value={adres} onChange={(e) => setAdres(e.target.value)} maxLength={500} placeholder="Mahalle, sokak, no, ilçe / il" ipucu="Adresiniz satıcıya yalnızca gönderim için gösterilir." />}
        <div className="mt-6 flex flex-wrap gap-3">
          <Buton className="flex-1" disabled={mesgul || adresEksik || doldu} onClick={() => gonder(true)}>Ödemeyi onayla</Buton>
          <Buton tur="ikincil" disabled={mesgul || doldu} onClick={() => gonder(false)}>Ödemeyi reddet</Buton>
        </div>
        <p className="mt-3 text-sm text-ikincil">Tutar, teslimat tamamlanana kadar emanette bekletilir.</p>
      </Kutu>
    </div>
  );
}
