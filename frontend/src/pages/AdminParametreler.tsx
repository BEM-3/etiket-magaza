// W10 — FR-45, NFR-22
import { useState, type FormEvent } from 'react';
import { tarihSaat } from '../api/bicim';
import { api, hataOku, useVeri } from '../api/istemci';
import { Buton, Hata, SayfaBasligi, useMesgul, Yukleniyor } from '../components/arayuz';
import { useBildirim } from '../components/bildirim';

type Parametre = { kod: string; deger: string; aciklama: string; guncelleyen: string | null; guncelleme_tarihi: string | null };

function Satir({ p, bitti }: { p: Parametre; bitti: () => void }) {
  const [deger, setDeger] = useState(p.deger);
  const [hata, setHata] = useState('');
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();
  const gonder = (e: FormEvent) => {
    e.preventDefault();
    void calistir(async () => {
      setHata('');
      try {
        await api.put(`/admin/parametreler/${p.kod}`, { deger: deger.trim().replace(/^(\d+),(\d+)$/, '$1.$2') });
        bildirim.basari('Parametre güncellendi.');
        bitti();
      } catch (x) {
        setHata(hataOku(x).mesaj);
      }
    });
  };
  return (
    <li className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-6 gap-y-2 py-3 md:grid-cols-[minmax(0,1fr)_auto_13rem]">
      <div><label htmlFor={p.kod} className="font-medium">{p.aciklama}</label><p className="font-mono text-xs break-all text-ikincil">{p.kod}</p>{hata && <p className="text-sm text-hata" role="alert">{hata}</p>}</div>
      <form onSubmit={gonder} className="flex gap-2">
        <input id={p.kod} className={`girdi ${p.kod === 'RESMI_TATILLER' ? 'w-full! min-w-0 md:w-72!' : 'w-32!'}`} value={deger} onChange={(e) => setDeger(e.target.value)} aria-invalid={Boolean(hata)} />
        <Buton type="submit" tur="ikincil" disabled={mesgul || deger.trim() === p.deger}>Kaydet</Buton>
      </form>
      <p className="text-sm text-ikincil">{p.guncelleme_tarihi ? `${p.guncelleyen}, ${tarihSaat(p.guncelleme_tarihi)}` : 'Varsayılan değer'}</p>
    </li>
  );
}

export default function AdminParametreler() {
  const { veri, hata, yenile } = useVeri<Parametre[]>('/admin/parametreler');
  if (hata && !veri) return <Hata mesaj={hata} yenile={yenile} />;
  if (!veri) return <Yukleniyor />;
  return (
    <>
      <SayfaBasligi aciklama="Değişiklikler hemen uygulanır; değiştiren kişi ve tarih kaydedilir. Yayındaki ilanların fiyat aralığı etkilenmez.">Sistem parametreleri</SayfaBasligi>
      <ul className="divide-y rounded-lg border bg-yuzey px-4 sm:px-5">{veri.map((p) => <Satir key={p.kod + p.deger} p={p} bitti={yenile} />)}</ul>
    </>
  );
}
