// FR-42: tarih aralıklı göstergeler, tablolar, CSV ve aylık ciro grafiği
import { useState } from 'react';
import { sayi, tl } from '../api/bicim';
import { api, useVeri } from '../api/istemci';
import { Bos, Buton, Hata, Kutu, Ozet, Yukleniyor } from './arayuz';
import { useBildirim } from './bildirim';

type Gosterge = { ad: string; deger: number; birim: 'adet' | 'tl' | 'yuzde' };
type Tablo = { ad: string; basliklar: string[]; satirlar: (string | number)[][] };
type Ay = { ay: string; magaza: number; ikinci_el: number };
export type PanoVeri = { gostergeler: Gosterge[]; tablolar: Record<string, Tablo>; aylik?: Ay[] };

const gun = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const goster = (g: Gosterge) => (g.birim === 'tl' ? tl(g.deger) : g.birim === 'yuzde' ? `%${sayi(g.deger)}` : sayi(g.deger));

function AylikGrafik({ aylar }: { aylar: Ay[] }) {
  const [secili, setSecili] = useState<number | null>(null);
  const enBuyuk = Math.max(1, ...aylar.map((a) => a.magaza + a.ikinci_el));
  const basamak = 10 ** Math.floor(Math.log10(enBuyuk));
  const ust = Math.ceil(enBuyuk / basamak) * basamak;
  const ayAdi = (ay: string, uzun = false) => new Date(`${ay}-15`).toLocaleDateString('tr-TR', uzun ? { month: 'long', year: 'numeric' } : { month: 'short' });
  const s = secili === null ? null : aylar[secili];
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="flex gap-4">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-[#24365a]" />Mağaza</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-[#3f9a6e]" />İkinci el</span>
        </div>
        <p className="min-h-5 tabular-nums" aria-live="polite">{s && `${ayAdi(s.ay, true)}: mağaza ${tl(s.magaza)}, ikinci el ${tl(s.ikinci_el)}`}</p>
      </div>
      <div className="flex">
        <div className="relative mr-2 h-56 w-14 shrink-0 text-right text-xs text-ikincil tabular-nums">
          {[1, 0.5, 0].map((o) => <span key={o} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - o) * 100}%` }}>{sayi(ust * o)}</span>)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-56 border-b border-[#9aa39d]">
            {[0, 0.5].map((o) => <div key={o} className="absolute inset-x-0 border-t" style={{ top: `${o * 100}%` }} />)}
            <div className="absolute inset-0 flex items-end gap-1 sm:gap-2" onMouseLeave={() => setSecili(null)}>
              {aylar.map((a, i) => (
                <button
                  key={a.ay} type="button" onMouseEnter={() => setSecili(i)} onFocus={() => setSecili(i)} onClick={() => setSecili(i)}
                  aria-label={`${ayAdi(a.ay, true)}: mağaza ${tl(a.magaza)}, ikinci el ${tl(a.ikinci_el)}`}
                  className={`flex h-full flex-1 flex-col justify-end ${secili !== null && secili !== i ? 'opacity-45' : ''}`}
                >
                  <span className="mx-auto block w-full max-w-9 rounded-t-sm bg-[#3f9a6e]" style={{ height: `${(a.ikinci_el / ust) * 100}%`, marginBottom: a.ikinci_el && a.magaza ? 2 : 0 }} />
                  <span className="mx-auto block w-full max-w-9 bg-[#24365a]" style={{ height: `${(a.magaza / ust) * 100}%` }} />
                </button>
              ))}
            </div>
          </div>
          <div className="mt-1 flex gap-1 text-center text-xs text-ikincil sm:gap-2" aria-hidden="true">{aylar.map((a) => <span key={a.ay} className="flex-1 truncate">{ayAdi(a.ay)}</span>)}</div>
        </div>
      </div>
    </div>
  );
}

export function DonemPanosu({ baslik, ust }: { baslik: string; ust?: boolean }) {
  const bugun = new Date();
  const [baslangic, setBaslangic] = useState(gun(new Date(bugun.getFullYear(), bugun.getMonth() - 5, 1)));
  const [bitis, setBitis] = useState(gun(bugun));
  const bildirim = useBildirim();
  const gecerli = Boolean(baslangic && bitis);
  const sorgu = `baslangic=${baslangic}&bitis=${bitis}`;
  const { veri, hata, yenile } = useVeri<PanoVeri>(gecerli ? `/dashboard?${sorgu}` : null);

  const indir = async (ad: string) => {
    try {
      const { data } = await api.get<Blob>(`/dashboard/csv/${ad}?${sorgu}`, { responseType: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(data);
      a.download = `${ad}_${baslangic}_${bitis}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      bildirim.hata(e);
    }
  };

  const Baslik = ust ? 'h1' : 'h2';
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Baslik className={ust ? 'text-3xl font-semibold' : 'text-xl font-semibold'}>{baslik}</Baslik>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <input type="date" className="girdi w-40!" aria-label="Başlangıç tarihi" value={baslangic} max={bitis} onChange={(e) => setBaslangic(e.target.value)} />
          <span aria-hidden="true">–</span>
          <input type="date" className="girdi w-40!" aria-label="Bitiş tarihi" value={bitis} min={baslangic} onChange={(e) => setBitis(e.target.value)} />
        </div>
      </div>
      {!gecerli ? <Bos>Başlangıç ve bitiş tarihini seçin.</Bos> : hata ? <Hata mesaj={hata} yenile={yenile} /> : !veri ? <Yukleniyor /> : (
        <>
          <Ozet gostergeler={veri.gostergeler.map((g) => ({ ad: g.ad, deger: goster(g) }))} />
          {veri.aylik && <Kutu baslik="Aylık ciro (₺)" sag={<Buton tur="ikincil" kucuk onClick={() => indir('aylik_ciro')}>CSV indir</Buton>}><AylikGrafik aylar={veri.aylik} /></Kutu>}
          {Object.entries(veri.tablolar).filter(([k]) => k !== 'aylik_ciro').map(([kod, t]) => (
            <Kutu key={kod} baslik={t.ad} sag={<Buton tur="ikincil" kucuk onClick={() => indir(kod)}>CSV indir</Buton>}>
              {t.satirlar.length === 0 ? <p className="text-ikincil">Bu dönemde kayıt yok.</p> : (
                <div className="overflow-x-auto">
                  <table className="tablo">
                    <thead><tr>{t.basliklar.map((b) => <th key={b}>{b}</th>)}</tr></thead>
                    <tbody>{t.satirlar.map((s, i) => <tr key={i}>{s.map((h, j) => <td key={j} className="tabular-nums">{typeof h === 'number' ? sayi(h) : h}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              )}
            </Kutu>
          ))}
        </>
      )}
    </section>
  );
}
