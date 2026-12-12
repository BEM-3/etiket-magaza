// W8 — FR-13, FR-15–FR-18, BR-02, BR-28
import { useState, type FormEvent } from 'react';
import { kodGoster, tarihSaat } from '../api/bicim';
import { api, hataOku, useVeri } from '../api/istemci';
import { Alan, Bos, Buton, Hata, KodAlani, kodTamam, Kutu, Not, SayfaBasligi, Secim, useMesgul, Yukleniyor } from '../components/arayuz';
import { useBildirim } from '../components/bildirim';

type Kalem = { kalem_id: number; urun: string; beden: string; renk: string; etiket_kodu: string | null };
type Siparis = { siparis_id: number; alici: string; teslimat_adresi: string; odeme_tarihi: string; kalemler: Kalem[] };
type Varyant = { varyant_id: number; urun: string; urun_durumu: string; beden: string; renk: string; stok: number };
type Yolda = { tur: string; siparis_id: number; takip_no: string; tarih: string | null };

function KalemSatiri({ k, sira, bitti }: { k: Kalem; sira: number; bitti: () => void }) {
  const [kod, setKod] = useState('');
  const [hata, setHata] = useState('');
  const [mesgul, calistir] = useMesgul();
  const yap = (is: () => Promise<unknown>) => calistir(async () => {
    setHata('');
    try {
      await is();
      setKod('');
      bitti();
    } catch (e) {
      setHata(hataOku(e).mesaj);
    }
  });
  return (
    <li className="py-2">
      <div className="flex flex-wrap items-center gap-3">
        <span className="min-w-56 flex-1">{sira}. <span className="font-medium">{k.urun}</span> <span className="text-ikincil">{k.beden} / {k.renk}</span></span>
        {k.etiket_kodu ? (
          <><span className="font-mono font-medium tracking-wider">{kodGoster(k.etiket_kodu)}</span><Buton tur="sade" kucuk disabled={mesgul} onClick={() => yap(() => api.delete(`/depo/kalemler/${k.kalem_id}/bagla`))}>Geri al</Buton></>
        ) : (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void yap(() => api.post(`/depo/kalemler/${k.kalem_id}/bagla`, { etiket_kodu: kod })); }}>
            <KodAlani deger={kod} degistir={setKod} gizliEtiket etiket={`${k.urun} etiket kodu`} className="w-52" />
            <Buton type="submit" disabled={mesgul || !kodTamam(kod)}>Bağla</Buton>
          </form>
        )}
      </div>
      {hata && <p className="mt-1 text-sm text-hata" role="alert">{hata}</p>}
    </li>
  );
}

function SiparisKarti({ s, bitti }: { s: Siparis; bitti: () => void }) {
  const [no, setNo] = useState('');
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();
  const eksik = s.kalemler.filter((k) => !k.etiket_kodu).length;
  const gonder = (e: FormEvent) => {
    e.preventDefault();
    void calistir(async () => {
      try {
        bildirim.basari((await api.post(`/depo/siparisler/${s.siparis_id}/kargo`, { takip_no: no })).data.mesaj);
        bitti();
      } catch (x) {
        bildirim.hata(x);
      }
    });
  };
  return (
    <article className="rounded-lg border bg-yuzey p-4">
      <h3 className="font-semibold">Sipariş #{s.siparis_id} <span className="font-sans font-normal text-ikincil">{s.alici}, ödeme {tarihSaat(s.odeme_tarihi)}</span></h3>
      <p className="text-sm text-ikincil">{s.teslimat_adresi}</p>
      <ol className="my-3 divide-y border-y">{s.kalemler.map((k, i) => <KalemSatiri key={k.kalem_id} k={k} sira={i + 1} bitti={bitti} />)}</ol>
      <form onSubmit={gonder} className="flex flex-wrap items-center gap-3">
        <input className="girdi w-52!" value={no} onChange={(e) => setNo(e.target.value)} disabled={eksik > 0} placeholder="Kargo takip numarası" aria-label={`Sipariş ${s.siparis_id} kargo takip numarası`} />
        <Buton type="submit" disabled={mesgul || eksik > 0 || no.trim().length < 6}>Kargoya ver</Buton>
        {eksik > 0 && <span className="text-sm text-ikincil">Önce {eksik} ürüne parça bağlayın.</span>}
      </form>
    </article>
  );
}

function StokGirisi({ degisti }: { degisti: () => void }) {
  const { veri: varyantlar, yenile } = useVeri<Varyant[]>('/depo/varyantlar');
  const [urun, setUrun] = useState('');
  const [varyant, setVaryant] = useState('');
  const [adet, setAdet] = useState('1');
  const [sonuc, setSonuc] = useState<{ baslik: string; kodlar: string[] } | null>(null);
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();
  const urunler = [...new Set(varyantlar?.map((v) => v.urun))];
  const secenekler = varyantlar?.filter((v) => v.urun === urun) ?? [];
  const secili = secenekler.find((v) => String(v.varyant_id) === varyant);
  const ad = (v: Varyant) => `${v.urun}, ${v.beden} / ${v.renk}`;

  const uret = (e: FormEvent) => {
    e.preventDefault();
    void calistir(async () => {
      try {
        const { data } = await api.post('/depo/stok', { varyant_id: Number(varyant), adet: Number(adet) });
        setSonuc({ baslik: `${data.kodlar.length} yeni parça: ${data.urun}, ${data.beden} / ${data.renk}`, kodlar: data.kodlar });
        bildirim.basari('Parçalar kaydedildi ve etiket kodları üretildi.');
        yenile();
        degisti();
      } catch (x) {
        bildirim.hata(x);
      }
    });
  };
  const listele = () => calistir(async () => {
    try {
      const { data } = await api.get<{ etiket_kodu: string }[]>(`/depo/varyantlar/${varyant}/parcalar`);
      setSonuc({ baslik: `Depodaki ${data.length} parça: ${ad(secili!)}`, kodlar: data.map((p) => p.etiket_kodu) });
    } catch (x) {
      bildirim.hata(x);
    }
  });

  return (
    <Kutu baslik="Stok girişi">
      <form onSubmit={uret} className="grid gap-4 sm:grid-cols-[2fr_2fr_6rem]">
        <Secim etiket="Ürün" value={urun} onChange={(e) => { setUrun(e.target.value); setVaryant(''); }}>
          <option value="" disabled>Seçin</option>{urunler.map((u) => <option key={u}>{u}</option>)}
        </Secim>
        <Secim etiket="Beden / renk" value={varyant} onChange={(e) => setVaryant(e.target.value)} disabled={!urun}>
          <option value="" disabled>Seçin</option>{secenekler.map((v) => <option key={v.varyant_id} value={v.varyant_id}>{v.beden} / {v.renk} (stok {v.stok})</option>)}
        </Secim>
        <Alan etiket="Adet" type="number" min={1} max={500} value={adet} onChange={(e) => setAdet(e.target.value)} />
        <div className="flex flex-wrap gap-2 sm:col-span-3">
          <Buton type="submit" disabled={mesgul || !varyant}>Parçaları kaydet ve kod üret</Buton>
          <Buton tur="ikincil" disabled={mesgul || !varyant} onClick={listele}>Depodaki kodları listele</Buton>
        </div>
      </form>
      {sonuc && (
        <div className="mt-5">
          <p className="mb-2 font-medium">{sonuc.baslik}</p>
          {sonuc.kodlar.length === 0 ? <p className="text-ikincil">Depoda parça yok.</p> : <ul className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">{sonuc.kodlar.map((k) => <li key={k} className="dikisli px-2 py-1 text-center font-mono text-sm tracking-wider">{kodGoster(k)}</li>)}</ul>}
        </div>
      )}
    </Kutu>
  );
}

function KargoSimulasyonu() {
  const { veri, hata, yenile } = useVeri<Yolda[]>('/kargo-simulasyonu/yoldakiler');
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();
  const teslim = (takip_no: string) => calistir(async () => {
    try {
      await api.post('/kargo-simulasyonu/teslim', { takip_no });
      bildirim.basari(`${takip_no} teslim edildi olarak bildirildi.`);
    } catch (e) {
      bildirim.hata(e);
    }
    yenile();
  });
  const TUR: Record<string, string> = { MAGAZA: 'Mağaza', IKINCI_EL: 'İkinci el', IADE: 'İade' };
  return (
    <Kutu baslik="Kargo simülasyonu (demo)" sag={<Buton tur="sade" kucuk onClick={yenile}>Yenile</Buton>}>
      <p className="mb-3 text-sm text-ikincil">Kargo firmasının teslim bildirimini taklit eder.</p>
      {hata ? <Not>{hata}</Not> : !veri ? <Yukleniyor /> : veri.length === 0 ? <p className="text-ikincil">Yolda gönderi yok.</p> : (
        <ul className="divide-y">
          {veri.map((y) => (
            <li key={y.takip_no} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{TUR[y.tur]} #{y.siparis_id} <span className="font-mono text-sm text-ikincil">{y.takip_no}</span></span>
              <Buton tur="ikincil" kucuk disabled={mesgul} onClick={() => teslim(y.takip_no)}>Teslimi simüle et</Buton>
            </li>
          ))}
        </ul>
      )}
    </Kutu>
  );
}

export default function Depo() {
  const { veri, hata, yenile } = useVeri<Siparis[]>('/depo/siparisler');
  const [surum, setSurum] = useState(0);
  const degisti = () => { yenile(); setSurum((s) => s + 1); };
  if (hata && !veri) return <Hata mesaj={hata} yenile={yenile} />;
  if (!veri) return <Yukleniyor />;
  return (
    <>
      <SayfaBasligi aciklama="Siparişler en eskiden yeniye sıralanır.">Depo paneli</SayfaBasligi>
      <div className="grid items-start gap-6 lg:grid-cols-[1.35fr_1fr]">
        <section className="space-y-4" aria-label="Hazırlanacak siparişler">
          <h2 className="text-xl font-semibold">Hazırlanacak siparişler ({veri.length})</h2>
          {veri.length === 0 ? <Bos>Hazırlanmayı bekleyen sipariş yok.</Bos> : veri.map((s) => <SiparisKarti key={s.siparis_id} s={s} bitti={degisti} />)}
        </section>
        <div className="space-y-6">
          <StokGirisi degisti={yenile} />
          <KargoSimulasyonu key={surum} />
        </div>
      </div>
    </>
  );
}
