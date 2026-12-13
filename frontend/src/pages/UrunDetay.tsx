// FR-07, FR-08, FR-15, FR-20, BR-26
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { tl } from '../api/bicim';
import { useVeri } from '../api/istemci';
import { useOturum } from '../auth/oturum';
import { Buton, Galeri, Hata, Not, Rozet, Yukleniyor } from '../components/arayuz';
import { useBildirim } from '../components/bildirim';
import { useSepet } from '../components/sepet';
import type { Filtreler } from './AnaSayfa';

type Urun = {
  urun_id: number; ad: string; aciklama: string; kumas: string; kategori: string; fiyat: number; eski_fiyat: number | null;
  gorseller: string[]; varyantlar: { varyant_id: number; beden: string; renk: string; stok: number }[]; ikinci_el_ilan_sayisi: number;
};

export default function UrunDetay() {
  const { id } = useParams();
  const { veri: u, hata } = useVeri<Urun>(`/vitrin/urunler/${id}`);
  const { veri: f } = useVeri<Filtreler>('/vitrin/filtreler');
  const { kullanici } = useOturum();
  const sepet = useSepet();
  const bildirim = useBildirim();
  const [renk, setRenk] = useState<string | null>(null);
  const [beden, setBeden] = useState<string | null>(null);

  if (hata) return <Hata mesaj={hata} />;
  if (!u) return <Yukleniyor />;

  const renkler = [...new Set(u.varyantlar.map((v) => v.renk))];
  const seciliRenk = renk ?? renkler[0];
  const bedenler = u.varyantlar.filter((v) => v.renk === seciliRenk);
  const secili = bedenler.find((v) => v.beden === beden);
  const enFazla = f?.kurallar.varyant_max_adet ?? 10;

  const ekle = () => {
    if (!secili) return bildirim.hata('Önce beden seçin.');
    if (sepet.ekle(secili.varyant_id, 1, Math.min(enFazla, secili.stok))) bildirim.basari(`${u.ad} (${secili.beden} / ${secili.renk}) sepete eklendi.`);
    else bildirim.hata(secili.stok < enFazla ? `Stokta yalnızca ${secili.stok} adet var ve tamamı sepetinizde.` : `Aynı beden ve renkten en fazla ${enFazla} adet alabilirsiniz.`);
  };

  const secenek = (ad: string, seciliMi: boolean, sec: () => void, kapali = false) => (
    <button key={ad} aria-pressed={seciliMi} disabled={kapali} onClick={sec} className={`min-h-11 min-w-12 rounded-md border px-3 ${seciliMi ? 'border-murekkep bg-murekkep text-white' : 'border-[#b9c0b8] bg-yuzey hover:border-murekkep'} disabled:border-cizgi disabled:bg-soluk disabled:text-[#8b948e] disabled:line-through`}>{ad}</button>
  );

  return (
    <div className="grid gap-8 md:grid-cols-2 lg:gap-14">
      <Galeri gorseller={u.gorseller} alt={u.ad} />
      <div className="space-y-6">
        <div>
          <p className="text-ikincil">{u.kategori}</p>
          <h1 className="text-3xl font-semibold">{u.ad}</h1>
          <p className="mt-2 flex items-baseline gap-3 text-2xl">
            <span className="font-semibold tabular-nums">{tl(u.fiyat)}</span>
            {u.eski_fiyat && <s className="text-lg text-ikincil">{tl(u.eski_fiyat)}</s>}
            {u.eski_fiyat && <Rozet tur="yesil">İndirimde</Rozet>}
          </p>
        </div>
        <div><p className="mb-2 font-medium">Renk: {seciliRenk}</p><div className="flex flex-wrap gap-2">{renkler.map((r) => secenek(r, r === seciliRenk, () => { setRenk(r); setBeden(null); }))}</div></div>
        <div><p className="mb-2 font-medium">Beden</p><div className="flex flex-wrap gap-2">{bedenler.map((v) => secenek(v.beden, v.beden === beden, () => setBeden(v.beden), v.stok === 0))}</div></div>
        {secili && secili.stok <= 3 && <p className="text-uyari">Son {secili.stok} adet.</p>}
        {kullanici && kullanici.rol !== 'UYE'
          ? <Not tur="notr">Personel hesaplarıyla sipariş verilemez.</Not>
          : <Buton className="w-full sm:w-64" onClick={ekle} disabled={u.varyantlar.every((v) => v.stok === 0)}>{u.varyantlar.every((v) => v.stok === 0) ? 'Tükendi' : 'Sepete ekle'}</Buton>}
        <div className="space-y-3 border-t pt-6">
          <p className="max-w-prose whitespace-pre-line">{u.aciklama}</p>
          <p className="text-ikincil">Kumaş: {u.kumas}</p>
          {f && <p className="text-ikincil">{tl(f.kurallar.kargo_ucretsiz_esik)} ve üzeri siparişlerde kargo ücretsiz.</p>}
          {u.ikinci_el_ilan_sayisi > 0 && <p><Link to={`/?tur=ikinci_el&q=${encodeURIComponent(u.ad)}`} className="text-dikis underline underline-offset-4">Bu ürünün {u.ikinci_el_ilan_sayisi} doğrulanmış ikinci el ilanını gör</Link></p>}
        </div>
      </div>
    </div>
  );
}
