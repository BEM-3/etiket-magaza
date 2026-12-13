// W7 — FR-07–FR-11
import { Fragment, useState, type FormEvent } from 'react';
import { tarih, tl } from '../api/bicim';
import { api, hataOku, useVeri } from '../api/istemci';
import { Alan, Bos, Buton, Gorsel, GorselSecici, Hata, Kutu, MetinAlani, Not, Pencere, Rozet, SayfaBasligi, Secim, useMesgul, Yukleniyor } from '../components/arayuz';
import { useBildirim } from '../components/bildirim';
import type { Filtreler } from './AnaSayfa';

type Urun = {
  urun_id: number; ad: string; aciklama: string; kumas: string; katalog_fiyati: number; guncel_fiyat: number; indirimli_fiyat: number | null;
  indirim_baslangic: string | null; indirim_bitis: string | null; urun_durumu: 'TASLAK' | 'SATISTA' | 'KALDIRILDI'; kategori_id: number; kategori: { ad: string };
  stok: number; gorseller: { gorsel_id: number; adres: string }[]; varyantlar: { varyant_id: number; beden: string; renk: string; stok: number }[];
};
type Kategori = Filtreler['kategoriler'][number];
const DURUM = { TASLAK: 'Taslak', SATISTA: 'Satışta', KALDIRILDI: 'Kaldırıldı' } as const;

const yol = (k: Kategori, hepsi: Kategori[]): string => {
  const ust = hepsi.find((x) => x.kategori_id === k.ust_kategori_id);
  return ust ? `${yol(ust, hepsi)} › ${k.ad}` : k.ad;
};
const derinlik = (k: Kategori, hepsi: Kategori[]): number => {
  const ust = hepsi.find((x) => x.kategori_id === k.ust_kategori_id);
  return ust ? derinlik(ust, hepsi) + 1 : 1;
};

function KategoriSecimi({ kategoriler, varsayilan }: { kategoriler: Kategori[]; varsayilan?: number }) {
  const secenekler = kategoriler.map((k) => ({ id: k.kategori_id, ad: yol(k, kategoriler) })).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  return (
    <Secim etiket="Kategori" name="kategori_id" defaultValue={varsayilan ?? ''} required>
      <option value="" disabled>Seçin</option>
      {secenekler.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
    </Secim>
  );
}

function UrunAlanlari({ u, kategoriler }: { u?: Urun; kategoriler: Kategori[] }) {
  return (
    <>
      <Alan etiket="Ürün adı" name="ad" defaultValue={u?.ad} required minLength={3} />
      <KategoriSecimi kategoriler={kategoriler} varsayilan={u?.kategori_id} />
      <Alan etiket="Katalog fiyatı (₺)" name="katalog_fiyati" type="number" step="0.01" min="0.01" defaultValue={u?.katalog_fiyati} required />
      <Alan etiket="Kumaş" name="kumas" defaultValue={u?.kumas} required />
      <MetinAlani etiket="Açıklama" name="aciklama" defaultValue={u?.aciklama} required minLength={10} />
    </>
  );
}

function YeniUrun({ kategoriler, bitti }: { kategoriler: Kategori[]; bitti: () => void }) {
  const [dosyalar, setDosyalar] = useState<File[]>([]);
  const [hata, setHata] = useState('');
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();
  const gonder = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    f.delete('gorseller');
    dosyalar.forEach((d) => f.append('gorseller', d));
    void calistir(async () => {
      try {
        await api.post('/katalog/urunler', f);
        bildirim.basari('Ürün taslak olarak kaydedildi. Beden ve renk ekleyip satışa açabilirsiniz.');
        bitti();
      } catch (x) {
        setHata(hataOku(x).mesaj);
      }
    });
  };
  return (
    <form onSubmit={gonder} className="space-y-4">
      {hata && <Not tur="kirmizi">{hata}</Not>}
      <UrunAlanlari kategoriler={kategoriler} />
      <div><p className="mb-2 text-sm font-medium">Görseller (1–8, JPG/PNG, en fazla 5 MB)</p><GorselSecici dosyalar={dosyalar} degistir={setDosyalar} enFazla={8} hata={setHata} /></div>
      <Buton type="submit" disabled={mesgul || dosyalar.length === 0}>Ürünü kaydet</Buton>
    </form>
  );
}

function KategoriPenceresi({ kategoriler, degisti }: { kategoriler: Kategori[]; degisti: () => void }) {
  const bildirim = useBildirim();
  const yap = async (is: () => Promise<unknown>, mesaj: string) => {
    try {
      await is();
      bildirim.basari(mesaj);
      degisti();
    } catch (e) {
      bildirim.hata(e);
    }
  };
  const ekle = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    void yap(async () => {
      await api.post('/katalog/kategoriler', { ad: f.get('ad'), ust_kategori_id: f.get('ust') ? Number(f.get('ust')) : null });
      form.reset();
    }, 'Kategori eklendi.');
  };
  const agac = (ust: number | null): React.ReactNode => (
    <ul className={ust === null ? '' : 'ml-4 border-l pl-3'}>
      {kategoriler.filter((k) => k.ust_kategori_id === ust).map((k) => (
        <li key={k.kategori_id}>
          <span className="flex items-center justify-between gap-2 py-0.5">{k.ad}
            {!kategoriler.some((x) => x.ust_kategori_id === k.kategori_id) && <Buton tur="sade" kucuk onClick={() => yap(() => api.delete(`/katalog/kategoriler/${k.kategori_id}`), 'Kategori silindi.')}>Sil</Buton>}
          </span>
          {agac(k.kategori_id)}
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-5">
      <form onSubmit={ekle} className="space-y-3">
        <Alan etiket="Kategori adı" name="ad" required minLength={2} />
        <Secim etiket="Üst kategori" name="ust" defaultValue="">
          <option value="">Yok (ana kategori)</option>
          {kategoriler.filter((k) => derinlik(k, kategoriler) < 3).map((k) => <option key={k.kategori_id} value={k.kategori_id}>{yol(k, kategoriler)}</option>)}
        </Secim>
        <Buton type="submit">Kategori ekle</Buton>
      </form>
      <div className="max-h-72 overflow-y-auto border-t pt-4">{agac(null)}</div>
    </div>
  );
}

function UrunDuzenle({ u, kategoriler, guncellendi }: { u: Urun; kategoriler: Kategori[]; guncellendi: () => void }) {
  const bildirim = useBildirim();
  const [yeni, setYeni] = useState<File[]>([]);
  const yap = async (is: () => Promise<unknown>, mesaj: string) => {
    try {
      await is();
      bildirim.basari(mesaj);
    } catch (e) {
      bildirim.hata(e);
    }
    guncellendi();
  };
  const form = (is: (f: Record<string, string>, el: HTMLFormElement) => Promise<unknown>, mesaj: string) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    void yap(() => is(Object.fromEntries(new FormData(el)) as Record<string, string>, el), mesaj);
  };
  const adres = `/katalog/urunler/${u.urun_id}`;
  const yerel = (t: string | null) => (t ? new Date(new Date(t).getTime() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '');

  return (
    <div className="grid gap-5 bg-soluk p-4 md:grid-cols-2">
      <Kutu baslik="Satış durumu">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(DURUM) as (keyof typeof DURUM)[]).map((d) => (
            <Buton key={d} kucuk tur={u.urun_durumu === d ? 'ana' : 'ikincil'} aria-pressed={u.urun_durumu === d} onClick={() => u.urun_durumu !== d && yap(() => api.patch(`${adres}/durum`, { urun_durumu: d }), `Ürün durumu: ${DURUM[d]}.`)}>{DURUM[d]}</Buton>
          ))}
        </div>
        <h3 className="mt-6 mb-2 font-semibold">Görseller</h3>
        <div className="mb-3 flex flex-wrap gap-2">
          {u.gorseller.map((g) => (
            <div key={g.gorsel_id} className="relative">
              <Gorsel src={g.adres} alt="" className="h-24 w-20 rounded-md" />
              {u.gorseller.length > 1 && <button onClick={() => yap(() => api.delete(`${adres}/gorseller/${g.gorsel_id}`), 'Görsel silindi.')} aria-label="Görseli sil" className="absolute -top-2 -right-2 grid h-7 w-7 place-items-center rounded-full bg-murekkep text-xs text-white">✕</button>}
            </div>
          ))}
        </div>
        {u.gorseller.length < 8 && (
          <div className="space-y-3">
            <GorselSecici dosyalar={yeni} degistir={setYeni} enFazla={8 - u.gorseller.length} hata={bildirim.hata} />
            {yeni.length > 0 && <Buton kucuk onClick={() => yap(async () => { const f = new FormData(); yeni.forEach((d) => f.append('gorseller', d)); await api.post(`${adres}/gorseller`, f); setYeni([]); }, 'Görseller eklendi.')}>Görselleri yükle</Buton>}
          </div>
        )}
      </Kutu>
      <Kutu baslik="Ürün bilgileri">
        <form className="space-y-3" onSubmit={form((f) => api.patch(adres, f), 'Ürün bilgileri kaydedildi.')}>
          <UrunAlanlari u={u} kategoriler={kategoriler} />
          <Buton type="submit" kucuk>Kaydet</Buton>
        </form>
      </Kutu>
      <Kutu baslik="İndirim">
        <form key={`${u.indirimli_fiyat}`} className="space-y-3" onSubmit={form((f) => api.put(`${adres}/indirim`, { ...f, indirim_baslangic: new Date(f.indirim_baslangic), indirim_bitis: new Date(f.indirim_bitis) }), 'İndirim kaydedildi.')}>
          <Alan etiket="İndirimli fiyat (₺)" name="indirimli_fiyat" type="number" step="0.01" min="0.01" required defaultValue={u.indirimli_fiyat ?? ''} />
          <Alan etiket="Başlangıç" name="indirim_baslangic" type="datetime-local" required defaultValue={yerel(u.indirim_baslangic)} />
          <Alan etiket="Bitiş" name="indirim_bitis" type="datetime-local" required defaultValue={yerel(u.indirim_bitis)} />
          <div className="flex gap-2">
            <Buton type="submit" kucuk>İndirimi kaydet</Buton>
            {u.indirimli_fiyat !== null && <Buton kucuk tur="ikincil" onClick={() => yap(() => api.delete(`${adres}/indirim`), 'İndirim kaldırıldı.')}>İndirimi kaldır</Buton>}
          </div>
        </form>
      </Kutu>
      <Kutu baslik="Beden ve renkler">
        {u.varyantlar.length === 0 ? <p className="mb-4 text-ikincil">Satışa açmak için en az bir beden ve renk ekleyin.</p> : (
          <ul className="mb-4 divide-y">
            {u.varyantlar.map((v) => (
              <li key={v.varyant_id} className="flex items-center justify-between py-1.5">
                <span>{v.beden} / {v.renk}</span>
                <span className="flex items-center gap-3 text-ikincil tabular-nums">stok {v.stok}{v.stok === 0 && <Buton tur="sade" kucuk onClick={() => yap(() => api.delete(`/katalog/varyantlar/${v.varyant_id}`), 'Varyant silindi.')}>Sil</Buton>}</span>
              </li>
            ))}
          </ul>
        )}
        <form className="flex flex-wrap items-end gap-2" onSubmit={form(async (f, el) => { await api.post(`${adres}/varyantlar`, f); el.reset(); }, 'Varyant eklendi.')}>
          <Alan etiket="Beden" name="beden" required className="w-24" />
          <Alan etiket="Renk" name="renk" required className="w-36" />
          <Buton type="submit" tur="ikincil">Ekle</Buton>
        </form>
      </Kutu>
    </div>
  );
}

export default function Katalog() {
  const { veri: urunler, hata, yenile } = useVeri<Urun[]>('/katalog/urunler');
  const filtre = useVeri<Filtreler>('/vitrin/filtreler');
  const [acik, setAcik] = useState<number | null>(null);
  const [pencere, setPencere] = useState<'urun' | 'kategori' | null>(null);
  if (hata && !urunler) return <Hata mesaj={hata} yenile={yenile} />;
  if (!urunler || !filtre.veri) return <Yukleniyor />;
  const kategoriler = filtre.veri.kategoriler;

  return (
    <>
      <SayfaBasligi sag={<div className="flex gap-2"><Buton tur="ikincil" onClick={() => setPencere('kategori')}>Kategoriler</Buton><Buton onClick={() => setPencere('urun')}>Yeni ürün</Buton></div>}>Katalog yönetimi</SayfaBasligi>
      {urunler.length === 0 ? <Bos>Henüz ürün yok.</Bos> : (
        <div className="overflow-x-auto rounded-lg border bg-yuzey">
          <table className="tablo">
            <thead><tr><th>Ürün</th><th>Fiyat</th><th>Satılabilir stok</th><th>Durum</th><th><span className="sr-only">İşlem</span></th></tr></thead>
            <tbody>
              {urunler.map((u) => (
                <Fragment key={u.urun_id}>
                  <tr>
                    <td><div className="flex items-center gap-3"><Gorsel src={u.gorseller[0]?.adres} alt="" className="h-14 w-11 rounded" /><div><span className="font-medium">{u.ad}</span><span className="block text-ikincil">{u.kategori.ad}</span></div></div></td>
                    <td className="tabular-nums">{tl(u.guncel_fiyat)}{u.indirimli_fiyat !== null && <span className="block text-ikincil">{u.guncel_fiyat < u.katalog_fiyati ? <s>{tl(u.katalog_fiyati)}</s> : `${tarih(u.indirim_baslangic)} indirim`}</span>}</td>
                    <td className="tabular-nums">{u.stok}</td>
                    <td><Rozet tur={u.urun_durumu === 'SATISTA' ? 'yesil' : u.urun_durumu === 'TASLAK' ? 'sari' : 'notr'}>{DURUM[u.urun_durumu]}</Rozet></td>
                    <td className="text-right"><Buton tur="ikincil" kucuk aria-expanded={acik === u.urun_id} onClick={() => setAcik(acik === u.urun_id ? null : u.urun_id)}>{acik === u.urun_id ? 'Kapat' : 'Düzenle'}</Buton></td>
                  </tr>
                  {acik === u.urun_id && <tr><td colSpan={5} className="p-0!"><UrunDuzenle u={u} kategoriler={kategoriler} guncellendi={yenile} /></td></tr>}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pencere acik={pencere === 'urun'} kapat={() => setPencere(null)} baslik="Yeni ürün"><YeniUrun kategoriler={kategoriler} bitti={() => { setPencere(null); yenile(); }} /></Pencere>
      <Pencere acik={pencere === 'kategori'} kapat={() => setPencere(null)} baslik="Kategoriler"><KategoriPenceresi kategoriler={kategoriler} degisti={filtre.yenile} /></Pencere>
    </>
  );
}
