import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { Link } from 'react-router';

type Tur = 'ana' | 'ikincil' | 'sade' | 'tehlike';
const BUTON: Record<Tur, string> = {
  ana: 'bg-murekkep text-white hover:bg-dikis disabled:bg-[#9aa39d]',
  ikincil: 'border border-[#b9c0b8] bg-yuzey hover:border-murekkep disabled:text-[#8b948e]',
  sade: 'text-dikis underline-offset-4 hover:underline disabled:text-[#8b948e] px-1!',
  tehlike: 'border border-hata text-hata hover:bg-hata hover:text-white disabled:opacity-50',
};
const butonSinifi = (tur: Tur, kucuk?: boolean) =>
  `inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-colors ${kucuk ? 'min-h-9 px-3 text-sm' : 'min-h-[42px] px-4'} ${BUTON[tur]}`;

export function Buton({ tur = 'ana', kucuk, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tur?: Tur; kucuk?: boolean }) {
  return <button type="button" {...p} className={`${butonSinifi(tur, kucuk)} ${className}`} />;
}

export function BagButon({ to, tur = 'ana', kucuk, className = '', children }: { to: string; tur?: Tur; kucuk?: boolean; className?: string; children: ReactNode }) {
  return <Link to={to} className={`${butonSinifi(tur, kucuk)} ${className}`}>{children}</Link>;
}

type AlanEk = { etiket: string; ipucu?: ReactNode; hata?: string };

export function Alan({ etiket, ipucu, hata, className = '', ...p }: InputHTMLAttributes<HTMLInputElement> & AlanEk) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{etiket}</label>
      <input id={id} className="girdi" aria-invalid={Boolean(hata)} aria-describedby={hata || ipucu ? `${id}-a` : undefined} {...p} />
      {(hata || ipucu) && <p id={`${id}-a`} className={`mt-1 text-sm ${hata ? 'text-hata' : 'text-ikincil'}`}>{hata ?? ipucu}</p>}
    </div>
  );
}

export function MetinAlani({ etiket, ipucu, hata, className = '', ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & AlanEk) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{etiket}</label>
      <textarea id={id} className="girdi min-h-24" aria-invalid={Boolean(hata)} {...p} />
      {(hata || ipucu) && <p className={`mt-1 text-sm ${hata ? 'text-hata' : 'text-ikincil'}`}>{hata ?? ipucu}</p>}
    </div>
  );
}

export function Secim({ etiket, className = '', children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement> & { etiket: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{etiket}</label>
      <select id={id} className="girdi" {...p}>{children}</select>
    </div>
  );
}

/** 12 haneli etiket kodu: yazarken XXXX-XXXX-XXXX biçimine getirir. */
export function KodAlani({ deger, degistir, etiket = 'Etiket kodu', gizliEtiket, ...p }: { deger: string; degistir: (k: string) => void; etiket?: string; gizliEtiket?: boolean; disabled?: boolean; autoFocus?: boolean; className?: string }) {
  const id = useId();
  const bicimle = (s: string) => s.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 12).replace(/(.{4})(?=.)/g, '$1-');
  return (
    <div className={p.className}>
      <label htmlFor={id} className={gizliEtiket ? 'sr-only' : 'mb-1 block text-sm font-medium'}>{etiket}</label>
      <input
        id={id} className="girdi font-mono tracking-wider uppercase" value={deger} placeholder="XXXX-XXXX-XXXX" maxLength={14}
        autoComplete="off" autoCapitalize="characters" spellCheck={false} disabled={p.disabled} autoFocus={p.autoFocus}
        onChange={(e) => degistir(bicimle(e.target.value))}
      />
    </div>
  );
}
export const kodTamam = (k: string) => k.replaceAll('-', '').length === 12;

export function Kutu({ baslik, sag, children, className = '' }: { baslik?: ReactNode; sag?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border bg-yuzey p-4 sm:p-5 ${className}`}>
      {(baslik || sag) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {baslik && <h2 className="text-lg font-semibold">{baslik}</h2>}
          {sag}
        </div>
      )}
      {children}
    </section>
  );
}

export function SayfaBasligi({ children, aciklama, sag }: { children: ReactNode; aciklama?: ReactNode; sag?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold">{children}</h1>
        {aciklama && <p className="mt-1 max-w-prose text-ikincil">{aciklama}</p>}
      </div>
      {sag}
    </header>
  );
}

type RozetTuru = 'notr' | 'yesil' | 'sari' | 'kirmizi';
const ROZET: Record<RozetTuru, string> = {
  notr: 'bg-soluk text-ikincil', yesil: 'bg-dikis-acik text-dikis', sari: 'bg-uyari-acik text-uyari', kirmizi: 'bg-hata-acik text-hata',
};
export function Rozet({ tur = 'notr', children }: { tur?: RozetTuru; children: ReactNode }) {
  return <span className={`inline-block rounded px-2 py-0.5 text-sm font-medium whitespace-nowrap ${ROZET[tur]}`}>{children}</span>;
}

export function Dogrulandi({ uzun }: { uzun?: boolean }) {
  return (
    <span className="dikisli inline-flex items-center gap-1.5 bg-dikis-acik px-2 py-0.5 text-sm font-medium text-dikis">
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="m2 6.5 2.8 2.8L10 3" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
      {uzun ? 'Mağaza Kaydıyla Doğrulandı' : 'Doğrulanmış'}
    </span>
  );
}

export function Not({ tur = 'sari', children }: { tur?: RozetTuru; children: ReactNode }) {
  return <div className={`rounded-md px-4 py-3 text-sm ${ROZET[tur]} ${tur === 'notr' ? 'text-murekkep!' : ''}`} role={tur === 'kirmizi' ? 'alert' : undefined}>{children}</div>;
}

export const Yukleniyor = () => <p className="py-16 text-center text-ikincil" role="status">Yükleniyor…</p>;

export function Hata({ mesaj, yenile }: { mesaj: string; yenile?: () => void }) {
  return (
    <div className="py-12 text-center">
      <p className="mb-4" role="alert">{mesaj}</p>
      {yenile && <Buton tur="ikincil" onClick={yenile}>Tekrar dene</Buton>}
    </div>
  );
}

export function Bos({ children, eylem }: { children: ReactNode; eylem?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed px-6 py-14 text-center text-ikincil">
      <p className="mx-auto max-w-prose">{children}</p>
      {eylem && <div className="mt-4">{eylem}</div>}
    </div>
  );
}

export function Gorsel({ src, alt, className = '' }: { src: string | null | undefined; alt: string; className?: string }) {
  if (!src) return <div className={`bg-soluk ${className}`} role="img" aria-label={alt} />;
  return <img src={src} alt={alt} loading="lazy" className={`bg-soluk object-cover ${className}`} />;
}

export function Galeri({ gorseller, alt }: { gorseller: string[]; alt: string }) {
  const [secili, setSecili] = useState(0);
  return (
    <div>
      <Gorsel src={gorseller[Math.min(secili, gorseller.length - 1)]} alt={alt} className="aspect-4/5 w-full rounded-lg" />
      {gorseller.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {gorseller.map((g, i) => (
            <button key={g} onClick={() => setSecili(i)} aria-label={`${i + 1}. görsel`} aria-pressed={i === secili} className={`overflow-hidden rounded-md border-2 ${i === secili ? 'border-murekkep' : 'border-transparent'}`}>
              <Gorsel src={g} alt="" className="h-20 w-16" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Ozet({ gostergeler }: { gostergeler: { ad: string; deger: ReactNode }[] }) {
  return (
    <dl className="mb-6 grid grid-cols-2 overflow-hidden rounded-lg border bg-yuzey sm:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]">
      {gostergeler.map((g) => (
        <div key={g.ad} className="-mt-px -ml-px border-t border-l px-4 py-3">
          <dt className="text-sm text-ikincil">{g.ad}</dt>
          <dd className="font-baslik mt-0.5 text-2xl font-semibold tabular-nums">{g.deger}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Seçilen görsellerin önizlemesi; JPG/PNG ve 5 MB sınırını seçim anında denetler (NFR-21). */
export function GorselSecici({ dosyalar, degistir, enFazla, hata }: { dosyalar: File[]; degistir: (d: File[]) => void; enFazla: number; hata: (m: string) => void }) {
  const [adresler, setAdresler] = useState<string[]>([]);
  useEffect(() => {
    const l = dosyalar.map((d) => URL.createObjectURL(d));
    setAdresler(l);
    return () => l.forEach((a) => URL.revokeObjectURL(a));
  }, [dosyalar]);

  const ekle = (yeni: File[]) => {
    const uygun = yeni.filter((d) => {
      if (!['image/jpeg', 'image/png'].includes(d.type)) return hata(`${d.name}: yalnızca JPG veya PNG yükleyebilirsiniz.`), false;
      if (d.size > 5 * 1024 * 1024) return hata(`${d.name}: dosya 5 MB’tan büyük.`), false;
      return true;
    });
    if (dosyalar.length + uygun.length > enFazla) hata(`En fazla ${enFazla} görsel ekleyebilirsiniz.`);
    degistir([...dosyalar, ...uygun].slice(0, enFazla));
  };

  return (
    <div className="flex flex-wrap gap-2">
      {adresler.map((a, i) => (
        <div key={a} className="relative">
          <img src={a} alt={`Seçilen görsel ${i + 1}`} className="h-24 w-20 rounded-md object-cover" />
          <button type="button" onClick={() => degistir(dosyalar.filter((_, j) => j !== i))} aria-label={`${i + 1}. görseli çıkar`} className="absolute -top-2 -right-2 grid h-7 w-7 place-items-center rounded-full bg-murekkep text-xs text-white">✕</button>
        </div>
      ))}
      {dosyalar.length < enFazla && (
        <label className="grid h-24 w-20 cursor-pointer place-items-center rounded-md border border-dashed border-[#9aa39d] text-center text-sm text-ikincil hover:border-murekkep focus-within:outline-2 focus-within:outline-dikis">
          Görsel ekle
          <input type="file" accept="image/jpeg,image/png" multiple className="sr-only" onChange={(e) => { ekle([...(e.target.files ?? [])]); e.target.value = ''; }} />
        </label>
      )}
    </div>
  );
}

export function Pencere({ acik, kapat, baslik, children }: { acik: boolean; kapat: () => void; baslik: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (acik) ref.current?.showModal();
    else ref.current?.close();
  }, [acik]);
  return (
    <dialog ref={ref} onClose={kapat} className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-lg bg-yuzey p-6" aria-label={baslik}>
      {acik && (
        <>
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 className="text-xl font-semibold">{baslik}</h2>
            <button onClick={kapat} aria-label="Pencereyi kapat" className="-m-2 p-2">✕</button>
          </div>
          {children}
        </>
      )}
    </dialog>
  );
}

/** İşlem sürerken butonu kilitler; hatayı çağıran ele alır. */
export function useMesgul() {
  const [mesgul, setMesgul] = useState(false);
  const calistir = async (is: () => Promise<unknown>) => {
    if (mesgul) return;
    setMesgul(true);
    try {
      await is();
    } finally {
      setMesgul(false);
    }
  };
  return [mesgul, calistir] as const;
}
