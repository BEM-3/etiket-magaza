// W9 — FR-40, FR-41, BR-14
import { useEffect, useState, type FormEvent } from 'react';
import { kodGoster, tarih, tarihSaat, tl } from '../api/bicim';
import { api, useVeri } from '../api/istemci';
import { Bos, Buton, Hata, Kutu, MetinAlani, Not, Rozet, SayfaBasligi, useMesgul, Yukleniyor } from '../components/arayuz';
import { useBildirim } from '../components/bildirim';

type Satir = { iade_id: number; siparis_id: number; urun: string; iade_durumu: string; acilis_tarihi: string; karar_tarihi: string | null; karar_veren: string | null };
type Detay = {
  iade_id: number; siparis_id: number; iade_durumu: string; urun: { ad: string; beden: string; renk: string };
  alici: { ad: string; uyari_sayisi: number }; satici: { ad: string; uyari_sayisi: number }; beklenen_kod: string; girilen_kodlar: string[];
  tutar: number; kargo_ucreti: number; satici_kod_onayi: boolean | null; iade_kargo_takip_no: string | null; gorseller: number[];
  karar_gerekcesi: string | null; karar_veren: string | null; karar_tarihi: string | null;
};
const DURUM: Record<string, string> = { ADMIN_INCELEMESINDE: 'Karar bekliyor', URUN_YOLDA: 'Alıcı haklı, ürün dönüyor', ONAYLANDI: 'Alıcı haklı', REDDEDILDI: 'Satıcı haklı' };

/** Yetkili uçtan okunan görsel (adres çubuğundan açılamaz). */
function YetkiliGorsel({ adres }: { adres: string }) {
  const [src, setSrc] = useState('');
  const [hata, setHata] = useState(false);
  useEffect(() => {
    let url = '';
    let iptal = false;
    api.get<Blob>(adres, { responseType: 'blob' }).then((r) => {
      if (iptal) return;
      url = URL.createObjectURL(r.data);
      setSrc(url);
    }).catch(() => setHata(true));
    return () => { iptal = true; URL.revokeObjectURL(url); };
  }, [adres]);
  if (hata) return <p className="text-sm text-hata">Fotoğraf açılamadı.</p>;
  return src ? <a href={src} target="_blank" rel="noreferrer"><img src={src} alt="Alıcının yüklediği etiket fotoğrafı" className="h-44 rounded-md border object-cover" /></a> : <div className="h-44 w-36 rounded-md bg-soluk" />;
}

function DetayPaneli({ id, kararVerildi }: { id: number; kararVerildi: () => void }) {
  const { veri: d, hata, yenile } = useVeri<Detay>(`/admin/uyusmazliklar/${id}`);
  const [karar, setKarar] = useState<'ALICI' | 'SATICI' | null>(null);
  const [gerekce, setGerekce] = useState('');
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();
  if (hata) return <Hata mesaj={hata} />;
  if (!d) return <Yukleniyor />;
  const gonder = (e: FormEvent) => {
    e.preventDefault();
    void calistir(async () => {
      try {
        bildirim.basari((await api.post(`/admin/uyusmazliklar/${id}/karar`, { karar, gerekce })).data.mesaj);
        yenile();
        kararVerildi();
      } catch (x) {
        bildirim.hata(x);
      }
    });
  };
  const uyari = (n: number) => `${n} uyarı`;
  return (
    <Kutu baslik={`Uyuşmazlık #${d.iade_id}: ${d.urun.ad} (${d.urun.beden} / ${d.urun.renk})`} sag={<Rozet tur={d.iade_durumu === 'ADMIN_INCELEMESINDE' ? 'sari' : 'notr'}>{DURUM[d.iade_durumu]}</Rozet>}>
      <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        <div><dt className="text-sm text-ikincil">Alıcı</dt><dd>{d.alici.ad}, {uyari(d.alici.uyari_sayisi)}</dd></div>
        <div><dt className="text-sm text-ikincil">Satıcı</dt><dd>{d.satici.ad}, {uyari(d.satici.uyari_sayisi)}</dd></div>
        <div><dt className="text-sm text-ikincil">Sipariş ve tutar</dt><dd>#{d.siparis_id}, {tl(d.tutar)} + {tl(d.kargo_ucreti)} kargo</dd></div>
        <div><dt className="text-sm text-ikincil">İlandaki parçanın kodu</dt><dd className="font-mono font-medium tracking-wider">{kodGoster(d.beklenen_kod)}</dd></div>
        <div className="sm:col-span-2"><dt className="text-sm text-ikincil">Alıcının girdiği kodlar</dt><dd className="flex flex-wrap gap-x-5 font-mono tracking-wider">{d.girilen_kodlar.map((k, i) => <span key={i}>{kodGoster(k)}</span>)}</dd></div>
      </dl>
      <h3 className="mt-5 mb-2 font-semibold">Etiket fotoğrafı</h3>
      {d.gorseller.length === 0 ? <p className="text-ikincil">Alıcı henüz fotoğraf yüklemedi.</p> : <div className="flex flex-wrap gap-3">{d.gorseller.map((g) => <YetkiliGorsel key={g} adres={`/admin/uyusmazliklar/${id}/gorseller/${g}`} />)}</div>}

      {d.satici_kod_onayi === false && <div className="mt-5"><Not>Ürün satıcıya geri döndü ancak satıcının girdiği kod eşleşmedi. Bu ikinci inceleme: “Alıcı haklı” kararı ödemeyi doğrudan iade eder.</Not></div>}
      {d.karar_gerekcesi && <div className="mt-5"><Not tur="notr"><p className="whitespace-pre-line">{d.karar_gerekcesi}</p><p className="mt-1 text-ikincil">{d.karar_veren}, {tarihSaat(d.karar_tarihi)}</p></Not></div>}

      {d.iade_durumu === 'ADMIN_INCELEMESINDE' && (
        <form onSubmit={gonder} className="mt-6 space-y-4 rounded-md bg-soluk p-4">
          <fieldset>
            <legend className="mb-2 font-semibold">Karar</legend>
            <div className="flex flex-wrap gap-2">
              {([['ALICI', 'Alıcı haklı'], ['SATICI', 'Satıcı haklı']] as const).map(([k, ad]) => <Buton key={k} tur={karar === k ? 'ana' : 'ikincil'} aria-pressed={karar === k} onClick={() => setKarar(k)}>{ad}</Buton>)}
            </div>
            {karar && <p className="mt-2 text-sm text-ikincil">{karar === 'ALICI' ? 'Alıcı ürünü geri gönderir. Satıcı kodu doğrulayınca ödeme iade edilir ve satıcıya 1 uyarı yazılır.' : 'Teslimat onaylanmış sayılır, ödeme serbest kalır ve alıcıya 1 uyarı yazılır.'}</p>}
          </fieldset>
          <MetinAlani etiket="Gerekçe (zorunlu)" value={gerekce} onChange={(e) => setGerekce(e.target.value)} maxLength={1000} ipucu="Taraflara e-postayla iletilir." />
          <Buton type="submit" disabled={mesgul || !karar || gerekce.trim().length < 10}>Kararı kaydet</Buton>
        </form>
      )}
    </Kutu>
  );
}

export default function AdminUyusmazliklar() {
  const [durum, setDurum] = useState<'bekleyen' | 'sonuclanan'>('bekleyen');
  const { veri, hata, yenile } = useVeri<Satir[]>(`/admin/uyusmazliklar?durum=${durum}`);
  const [secili, setSecili] = useState<number | null>(null);
  const aktif = secili ?? veri?.[0]?.iade_id ?? null;
  return (
    <>
      <SayfaBasligi sag={<div className="flex gap-2" role="group" aria-label="Durum">{([['bekleyen', 'Bekleyen'], ['sonuclanan', 'Karara bağlanan']] as const).map(([k, ad]) => <Buton key={k} kucuk tur={durum === k ? 'ana' : 'ikincil'} aria-pressed={durum === k} onClick={() => { setDurum(k); setSecili(null); }}>{ad}</Buton>)}</div>}>Kod uyuşmazlıkları</SayfaBasligi>
      {hata ? <Hata mesaj={hata} yenile={yenile} /> : !veri ? <Yukleniyor /> : veri.length === 0 && !secili ? <Bos>{durum === 'bekleyen' ? 'Karar bekleyen uyuşmazlık yok.' : 'Karara bağlanmış uyuşmazlık yok.'}</Bos> : (
        <div className="grid items-start gap-6 lg:grid-cols-[18rem_1fr]">
          <ul className="overflow-hidden rounded-lg border bg-yuzey">
            {veri.length === 0 && <li className="px-4 py-3 text-ikincil">Başka kayıt yok.</li>}
            {veri.map((s) => (
              <li key={s.iade_id} className="border-b last:border-0">
                <button onClick={() => setSecili(s.iade_id)} aria-current={aktif === s.iade_id} className={`w-full px-4 py-3 text-left ${aktif === s.iade_id ? 'bg-soluk font-medium' : 'hover:bg-soluk'}`}>
                  #{s.iade_id}, sipariş #{s.siparis_id}<span className="block text-sm font-normal text-ikincil">{s.urun}, {tarih(s.karar_tarihi ?? s.acilis_tarihi)}</span>
                </button>
              </li>
            ))}
          </ul>
          {aktif && <DetayPaneli key={aktif} id={aktif} kararVerildi={() => { setSecili(aktif); yenile(); }} />}
        </div>
      )}
    </>
  );
}
