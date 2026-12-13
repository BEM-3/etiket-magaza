// W4 — FR-27–FR-31, BR-03–BR-07, BR-13, BR-19
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { tarih, tl, yuzde } from '../api/bicim';
import { api, hataOku, useVeri } from '../api/istemci';
import { Alan, Buton, Dogrulandi, Gorsel, GorselSecici, Hata, KodAlani, kodTamam, Kutu, MetinAlani, Not, useMesgul, Yukleniyor } from '../components/arayuz';
import { useBildirim } from '../components/bildirim';

type Profil = { tamam: boolean; iban: string | null; tc: string | null; ilan_kilit_bitis: string | null };
type Aralik = { durum: string; ad: string; tanim: string; min: number; max: number; uygun: boolean };
type Dogrulama = {
  dogrulama_belirteci: string; urun: { ad: string; kategori: string; beden: string; renk: string; gorsel: string | null };
  odenen_fiyat: number; katalog_fiyati: number; referans_fiyat: number; araliklar: Aralik[]; komisyon_kademeleri: { ust: number | null; oran: number }[];
};

export function SaticiProfili({ profil, kaydedildi }: { profil: Profil; kaydedildi: () => void }) {
  const [hata, setHata] = useState<{ mesaj: string; alan?: string } | null>(null);
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();
  const gonder = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    void calistir(async () => {
      setHata(null);
      try {
        await api.put('/satici/profil', Object.fromEntries(new FormData(form)));
        form.reset();
        bildirim.basari('Satıcı profiliniz kaydedildi.');
        kaydedildi();
      } catch (x) {
        setHata(hataOku(x));
      }
    });
  };
  return (
    <form onSubmit={gonder} className="max-w-md space-y-4" autoComplete="off" noValidate>
      <p className="text-ikincil">Hakedişinizin ödenebilmesi için gereklidir. Şifrelenerek saklanır, ekranda yalnızca son 4 hanesi görünür.</p>
      {profil.tamam && <Not tur="yesil">Kayıtlı IBAN {profil.iban}, TC kimlik no {profil.tc}</Not>}
      <Alan etiket="IBAN" name="iban" placeholder="TR.. .... .... .... .... .... .." hata={hata?.alan === 'iban' ? hata.mesaj : undefined} />
      <Alan etiket="TC kimlik numarası" name="tc" inputMode="numeric" maxLength={11} hata={hata?.alan === 'tc' ? hata.mesaj : undefined} />
      {hata && !['iban', 'tc'].includes(hata.alan ?? '') && <Not tur="kirmizi">{hata.mesaj}</Not>}
      <Buton type="submit" disabled={mesgul}>{profil.tamam ? 'Bilgileri güncelle' : 'Kaydet ve devam et'}</Buton>
    </form>
  );
}

function KodAdimi({ dogrulandi, profileDon }: { dogrulandi: (d: Dogrulama) => void; profileDon: () => void }) {
  const [kod, setKod] = useState('');
  const [hata, setHata] = useState('');
  const [feragat, setFeragat] = useState<string | null>(null);
  const [onay, setOnay] = useState(false);
  const [mesgul, calistir] = useMesgul();
  const gonder = (e: FormEvent) => {
    e.preventDefault();
    void calistir(async () => {
      setHata('');
      try {
        dogrulandi((await api.post<Dogrulama>('/ilanlar/kod-dogrula', { etiket_kodu: kod, feragat: feragat !== null && onay })).data);
      } catch (x) {
        const h = hataOku(x);
        if (h.kod === 'PROFIL_EKSIK') return profileDon();
        if (h.kod === 'FERAGAT_GEREKLI') setFeragat(String(h.cayma_bitis));
        setHata(h.mesaj);
      }
    });
  };
  return (
    <form onSubmit={gonder} className="max-w-md space-y-4">
      <p className="text-ikincil">Ürünün içindeki dikili etikette yazan 12 haneli kodu girin. Kod, ürünün mağazamızdan alındığını ve şu anda sizde olduğunu kanıtlar.</p>
      <KodAlani deger={kod} degistir={(k) => { setKod(k); setFeragat(null); setOnay(false); setHata(''); }} autoFocus />
      {hata && <Not tur={feragat ? 'sari' : 'kirmizi'}>{hata}</Not>}
      {feragat && (
        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-dikis" checked={onay} onChange={(e) => setOnay(e.target.checked)} />
          <span>{tarih(feragat)} tarihine kadar süren iade hakkımdan bu ürün için feragat ediyorum.</span>
        </label>
      )}
      <Buton type="submit" disabled={mesgul || !kodTamam(kod) || (feragat !== null && !onay)}>{mesgul ? 'Doğrulanıyor…' : 'Kodu doğrula'}</Buton>
      <p className="text-sm text-ikincil">Art arda hatalı kod girilirse ilan verme özelliği geçici olarak kilitlenir.</p>
    </form>
  );
}

function IlanAdimi({ d, basaDon }: { d: Dogrulama; basaDon: () => void }) {
  const ilk = d.araliklar.find((a) => a.uygun)!;
  const [durum, setDurum] = useState(ilk.durum);
  const aralik = d.araliklar.find((a) => a.durum === durum)!;
  const orta = (a: Aralik) => String(Math.round((a.min + a.max) / 2));
  const [fiyat, setFiyat] = useState(orta(ilk));
  const [aciklama, setAciklama] = useState('');
  const [dosyalar, setDosyalar] = useState<File[]>([]);
  const bildirim = useBildirim();
  const git = useNavigate();
  const [mesgul, calistir] = useMesgul();

  const n = Number(fiyat.replace(',', '.'));
  const fiyatUygun = Number.isFinite(n) && n >= aralik.min && n <= aralik.max;
  const oran = d.komisyon_kademeleri.find((k) => k.ust === null || n <= k.ust)!.oran;
  const komisyon = Math.round(n * oran * 100) / 100;

  const gonder = (e: FormEvent) => {
    e.preventDefault();
    void calistir(async () => {
      const f = new FormData();
      f.append('dogrulama_belirteci', d.dogrulama_belirteci);
      f.append('durum_derecesi', durum);
      f.append('fiyat', String(n));
      f.append('aciklama', aciklama);
      dosyalar.forEach((x) => f.append('gorseller', x));
      try {
        const { data } = await api.post('/ilanlar', f);
        bildirim.basari('İlanınız yayında.');
        git(`/ikinci-el/${data.ilan_id}`);
      } catch (x) {
        bildirim.hata(x);
        if (hataOku(x).kod === 'DOGRULAMA_BITTI') basaDon();
      }
    });
  };

  return (
    <form onSubmit={gonder} className="grid items-start gap-8 md:grid-cols-[18rem_1fr]">
      <div className="space-y-4">
        <Gorsel src={d.urun.gorsel} alt={d.urun.ad} className="aspect-4/5 w-full rounded-lg" />
        <Dogrulandi uzun />
        <div><h2 className="text-lg font-semibold">{d.urun.ad}</h2><p className="text-ikincil">{d.urun.kategori}, {d.urun.beden} / {d.urun.renk}</p></div>
        <dl className="divide-y border-y text-sm">
          {[['Senin ödediğin', d.odenen_fiyat], ['Mağaza fiyatı', d.katalog_fiyati], ['Referans fiyat', d.referans_fiyat]].map(([ad, f], i) => (
            <div key={ad} className={`flex justify-between py-2 ${i === 2 ? 'font-semibold' : ''}`}><dt>{ad}</dt><dd className="tabular-nums">{tl(f as number)}</dd></div>
          ))}
        </dl>
      </div>
      <div className="space-y-6">
        <fieldset>
          <legend className="mb-2 font-semibold">Ürünün durumu</legend>
          <div className="space-y-2">
            {d.araliklar.map((a) => (
              <label key={a.durum} className={`flex items-center gap-3 rounded-md border bg-yuzey px-4 py-3 ${!a.uygun ? 'opacity-60' : durum === a.durum ? 'border-murekkep ring-1 ring-murekkep' : 'hover:border-murekkep'}`}>
                <input type="radio" name="durum" className="accent-dikis" checked={durum === a.durum} disabled={!a.uygun} onChange={() => { setDurum(a.durum); setFiyat(orta(a)); }} />
                <span className="flex-1"><span className="font-medium">{a.ad}</span><span className="block text-sm text-ikincil">{a.tanim}</span></span>
                <span className="text-sm whitespace-nowrap tabular-nums">{a.uygun ? `${tl(a.min)} – ${tl(a.max)}` : 'Bu durumda satılamaz'}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <Alan etiket="Fiyat (₺)" inputMode="decimal" value={fiyat} onChange={(e) => setFiyat(e.target.value)} hata={fiyatUygun ? undefined : `Fiyat ${tl(aralik.min)} ile ${tl(aralik.max)} arasında olmalıdır.`} className="max-w-xs" />
          <input type="range" aria-label="Fiyat çubuğu" min={aralik.min} max={aralik.max} step="1" value={fiyatUygun ? n : aralik.min} onChange={(e) => setFiyat(e.target.value)} className="mt-3 w-full accent-dikis" />
          <div className="flex justify-between text-sm text-ikincil tabular-nums"><span>{tl(aralik.min)}</span><span>{tl(aralik.max)}</span></div>
          {fiyatUygun && <div className="mt-3"><Not tur="notr">Satılırsa eline geçecek: <strong className="tabular-nums">{tl(n - komisyon)}</strong> <span className="text-ikincil">({yuzde(oran)} komisyon: {tl(komisyon)})</span></Not></div>}
        </div>
        <div>
          <p className="mb-1 font-semibold">Güncel fotoğraflar (3–8)</p>
          <p className="mb-3 text-sm text-ikincil">Ürünün şu anki halini gösterin, kusurları yakından çekin. Etiket kodunun okunmadığından emin olun. JPG veya PNG, en fazla 5 MB.</p>
          <GorselSecici dosyalar={dosyalar} degistir={setDosyalar} enFazla={8} hata={bildirim.hata} />
        </div>
        <MetinAlani etiket="Açıklama" value={aciklama} maxLength={500} onChange={(e) => setAciklama(e.target.value)} ipucu={`${aciklama.length} / 500`} />
        <div>
          <Buton type="submit" disabled={mesgul || !fiyatUygun || dosyalar.length < 3 || !aciklama.trim()}>{mesgul ? 'Yayınlanıyor…' : 'İlanı yayınla'}</Buton>
          {(dosyalar.length < 3 || !aciklama.trim()) && <p className="mt-2 text-sm text-ikincil">Yayınlamak için en az 3 fotoğraf ve açıklama ekleyin.</p>}
        </div>
      </div>
    </form>
  );
}

export default function IlanVer() {
  const { veri: profil, hata, yenile } = useVeri<Profil>('/satici/profil');
  const [d, setD] = useState<Dogrulama | null>(null);
  if (hata) return <Hata mesaj={hata} yenile={yenile} />;
  if (!profil) return <Yukleniyor />;
  const adim = !profil.tamam ? 0 : d ? 2 : 1;
  return (
    <>
      <p className="mb-2"><Link to="/gardirop" className="text-ikincil hover:underline">← Gardırobum</Link></p>
      <h1 className="mb-4 text-3xl font-semibold">İkinci ele çıkar</h1>
      <ol className="mb-8 grid grid-cols-3 gap-2">
        {['Satıcı profili', 'Etiket kodu', 'İlan bilgileri'].map((ad, i) => (
          <li key={ad} aria-current={i === adim ? 'step' : undefined} className={`border-t-2 pt-2 ${i <= adim ? 'border-murekkep' : 'border-cizgi text-ikincil'} ${i === adim ? 'font-semibold' : ''}`}>{i + 1}. {ad}</li>
        ))}
      </ol>
      {adim === 0 && <Kutu><SaticiProfili profil={profil} kaydedildi={yenile} /></Kutu>}
      {adim === 1 && (profil.ilan_kilit_bitis
        ? <Not tur="kirmizi">Çok sayıda hatalı kod girildiği için ilan verme özelliğiniz {new Date(profil.ilan_kilit_bitis).toLocaleString('tr-TR')} tarihine kadar kilitli.</Not>
        : <Kutu><KodAdimi dogrulandi={setD} profileDon={yenile} /></Kutu>)}
      {adim === 2 && <IlanAdimi d={d!} basaDon={() => setD(null)} />}
    </>
  );
}
