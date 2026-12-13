// W8 — FR-13, FR-15
import { useState, type FormEvent } from 'react';
import { kodGoster } from '../api/bicim';
import { api, useVeri } from '../api/istemci';
import { Alan, Buton, Kutu, SayfaBasligi, Secim, useMesgul } from '../components/arayuz';
import { useBildirim } from '../components/bildirim';

type Varyant = { varyant_id: number; urun: string; urun_durumu: string; beden: string; renk: string; stok: number };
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
export default function Depo() {
  return (
    <>
      <SayfaBasligi aciklama="Gelen parçaları kaydedin; her parça için benzersiz etiket kodu üretilir.">Depo paneli</SayfaBasligi>
      <div className="max-w-3xl">
        <StokGirisi degisti={() => undefined} />
      </div>
    </>
  );
}
