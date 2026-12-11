// W1 — FR-12
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { tl } from '../api/bicim';
import { useVeri } from '../api/istemci';
import { Bos, Buton, Dogrulandi, Gorsel, Hata, Rozet, Yukleniyor } from '../components/arayuz';

export type Filtreler = {
  kategoriler: { kategori_id: number; ad: string; ust_kategori_id: number | null }[];
  bedenler: string[];
  renkler: string[];
  durumlar: { kod: string; ad: string; tanim: string }[];
  kurallar: { kargo_ucretsiz_esik: number; varyant_max_adet: number; rezervasyon_dakika: number };
};

type Kart = {
  tur: 'yeni' | 'ikinci_el'; id: number; ad: string; kategori: string; fiyat: number; eski_fiyat: number | null;
  gorsel: string | null; renkler: string[]; beden?: string; durum?: string; tukendi?: boolean;
};

const RENK_KODU: Record<string, string> = {
  Siyah: '#23272b', Krem: '#e6dcc8', Lacivert: '#24365a', Haki: '#6b6f4c', Bordo: '#6d2334', Gri: '#8d9296', Beyaz: '#ffffff', Camel: '#b58a5a', Yeşil: '#2f6b4f', Mavi: '#5b86b5',
};

export default function AnaSayfa() {
  const [sorgu, setSorgu] = useSearchParams();
  const [filtreAcik, setFiltreAcik] = useState(false);
  const tur = sorgu.get('tur') === 'ikinci_el' ? 'ikinci_el' : 'yeni';
  const { veri: f } = useVeri<Filtreler>('/vitrin/filtreler');
  const { veri, hata, yenile } = useVeri<{ toplam: number; sayfa_boyu: number; kayitlar: Kart[] }>(`/vitrin?${sorgu}`);
  const sayfa = Math.max(1, Number(sorgu.get('sayfa')) || 1);

  const ayarla = (degisiklik: Record<string, string | null>, sayfayiKoru = false) => {
    const p = new URLSearchParams(sorgu);
    for (const [k, v] of Object.entries(degisiklik)) if (v) p.set(k, v); else p.delete(k);
    if (!sayfayiKoru) p.delete('sayfa');
    setSorgu(p);
  };
  const coklu = (ad: string) => (sorgu.get(ad) ?? '').split(',').filter(Boolean);
  const degistir = (ad: string, deger: string) => {
    const l = coklu(ad);
    ayarla({ [ad]: (l.includes(deger) ? l.filter((x) => x !== deger) : [...l, deger]).join(',') });
  };
  const fiyatGonder = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    ayarla({ min: String(d.get('min') ?? ''), max: String(d.get('max') ?? '') });
  };
  const aktifFiltre = ['q', 'kategori_id', 'beden', 'renk', 'durum', 'min', 'max'].some((k) => sorgu.get(k));
  const seciliKategori = Number(sorgu.get('kategori_id')) || null;

  const agac = (ust: number | null, derinlik = 0): React.ReactNode =>
    f?.kategoriler.filter((k) => k.ust_kategori_id === ust).map((k) => (
      <li key={k.kategori_id}>
        <button
          onClick={() => ayarla({ kategori_id: seciliKategori === k.kategori_id ? null : String(k.kategori_id) })}
          aria-pressed={seciliKategori === k.kategori_id}
          style={{ paddingLeft: `${derinlik * 0.9}rem` }}
          className={`block w-full py-1 text-left hover:text-dikis ${seciliKategori === k.kategori_id ? 'font-semibold text-dikis' : derinlik === 0 ? 'font-medium' : 'text-ikincil'}`}
        >
          {k.ad}
        </button>
        <ul>{agac(k.kategori_id, derinlik + 1)}</ul>
      </li>
    ));

  const cip = (ad: string, deger: string, icerik: React.ReactNode) => {
    const secili = coklu(ad).includes(deger);
    return (
      <button key={deger} aria-pressed={secili} onClick={() => degistir(ad, deger)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 text-sm ${secili ? 'border-murekkep bg-murekkep text-white' : 'border-[#b9c0b8] bg-yuzey hover:border-murekkep'}`}>
        {icerik}
      </button>
    );
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[14rem_1fr]">
      <aside aria-label="Filtreler">
        <Buton tur="ikincil" className="w-full lg:hidden" aria-expanded={filtreAcik} onClick={() => setFiltreAcik(!filtreAcik)}>Filtreler{aktifFiltre ? ' (seçili)' : ''}</Buton>
        <div className={`${filtreAcik ? 'mt-4 block' : 'hidden'} space-y-6 lg:mt-0 lg:block`}>
          <fieldset><legend className="mb-2 font-semibold">Kategori</legend><ul className="text-[0.95rem]">{agac(null)}</ul></fieldset>
          <fieldset><legend className="mb-2 font-semibold">Beden</legend><div className="flex flex-wrap gap-1.5">{f?.bedenler.map((b) => cip('beden', b, b))}</div></fieldset>
          <fieldset>
            <legend className="mb-2 font-semibold">Renk</legend>
            <div className="flex flex-wrap gap-1.5">
              {f?.renkler.map((r) => cip('renk', r, <><span className="h-3 w-3 rounded-full border border-black/20" style={{ background: RENK_KODU[r] ?? '#c9cdc8' }} />{r}</>))}
            </div>
          </fieldset>
          {tur === 'ikinci_el' && (
            <fieldset><legend className="mb-2 font-semibold">Durum</legend><div className="flex flex-wrap gap-1.5">{f?.durumlar.map((d) => cip('durum', d.kod, d.ad))}</div></fieldset>
          )}
          <form onSubmit={fiyatGonder} key={`${sorgu.get('min')}-${sorgu.get('max')}`}>
            <fieldset>
              <legend className="mb-2 font-semibold">Fiyat (₺)</legend>
              <div className="flex items-center gap-2">
                <input name="min" inputMode="numeric" type="number" min={0} defaultValue={sorgu.get('min') ?? ''} placeholder="En az" aria-label="En az fiyat" className="girdi px-2!" />
                <span aria-hidden="true">–</span>
                <input name="max" inputMode="numeric" type="number" min={0} defaultValue={sorgu.get('max') ?? ''} placeholder="En çok" aria-label="En çok fiyat" className="girdi px-2!" />
              </div>
              <Buton type="submit" tur="ikincil" kucuk className="mt-2 w-full">Fiyatı uygula</Buton>
            </fieldset>
          </form>
          {aktifFiltre && <Buton tur="sade" kucuk onClick={() => setSorgu(tur === 'ikinci_el' ? { tur } : {})}>Filtreleri temizle</Buton>}
        </div>
      </aside>

      <div>
        <div className="mb-6 flex gap-6 border-b text-lg" role="group" aria-label="Ürün türü">
          {([['yeni', 'Yeni ürünler'], ['ikinci_el', 'İkinci el']] as const).map(([kod, ad]) => (
            <button key={kod} aria-pressed={tur === kod} onClick={() => ayarla({ tur: kod === 'yeni' ? null : kod, durum: null })} className={`-mb-px flex items-center gap-2 border-b-2 pb-3 ${tur === kod ? 'border-murekkep font-semibold' : 'border-transparent text-ikincil hover:text-murekkep'}`}>
              {ad}{kod === 'ikinci_el' && <Dogrulandi />}
            </button>
          ))}
        </div>

        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-semibold">{sorgu.get('q') ? `“${sorgu.get('q')}” araması` : tur === 'yeni' ? 'Yeni ürünler' : 'Doğrulanmış ikinci el'}</h1>
          {veri && <p className="text-ikincil">{veri.toplam} {tur === 'yeni' ? 'ürün' : 'ilan'}</p>}
        </div>

        {hata ? <Hata mesaj={hata} yenile={yenile} /> : !veri ? <Yukleniyor /> : veri.kayitlar.length === 0 ? (
          <Bos eylem={aktifFiltre && <Buton tur="ikincil" onClick={() => setSorgu(tur === 'ikinci_el' ? { tur } : {})}>Filtreleri temizle</Buton>}>
            {tur === 'yeni' ? 'Bu filtrelere uyan ürün yok.' : 'Bu filtrelere uyan ilan yok.'}
          </Bos>
        ) : (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
            {veri.kayitlar.map((k) => (
              <li key={`${k.tur}-${k.id}`} className="group relative">
                <div className="overflow-hidden rounded-lg"><Gorsel src={k.gorsel} alt="" className="aspect-4/5 w-full transition-transform duration-300 group-hover:scale-[1.03]" /></div>
                <div className="mt-3 space-y-1">
                  {k.tur === 'ikinci_el' && <Dogrulandi />}
                  <h2 className="leading-snug font-medium">
                    <Link to={k.tur === 'yeni' ? `/urun/${k.id}` : `/ikinci-el/${k.id}`} className="after:absolute after:inset-0 group-hover:underline">{k.ad}</Link>
                  </h2>
                  <p className="text-sm text-ikincil">{k.tur === 'yeni' ? k.renkler.join(', ') : `${k.beden} / ${k.renkler[0]}, ${k.durum}`}</p>
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-semibold tabular-nums">{tl(k.fiyat)}</span>
                    {k.eski_fiyat && k.eski_fiyat > k.fiyat && <s className="text-sm text-ikincil tabular-nums">{tl(k.eski_fiyat)}</s>}
                    {k.tukendi && <Rozet>Tükendi</Rozet>}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}

        {veri && veri.toplam > veri.sayfa_boyu && (
          <nav className="mt-10 flex items-center justify-center gap-4" aria-label="Sayfalar">
            <Buton tur="ikincil" disabled={sayfa <= 1} onClick={() => ayarla({ sayfa: String(sayfa - 1) }, true)}>Önceki</Buton>
            <span>{sayfa} / {Math.ceil(veri.toplam / veri.sayfa_boyu)}</span>
            <Buton tur="ikincil" disabled={sayfa * veri.sayfa_boyu >= veri.toplam} onClick={() => ayarla({ sayfa: String(sayfa + 1) }, true)}>Sonraki</Buton>
          </nav>
        )}
      </div>
    </div>
  );
}
