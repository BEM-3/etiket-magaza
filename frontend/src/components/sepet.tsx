// FR-20, BR-21: sepet yalnızca tarayıcıda tutulur ve yalnızca mağaza varyantı içerir.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type SepetKalemi = { varyant_id: number; adet: number };
type Deger = {
  kalemler: SepetKalemi[];
  toplamAdet: number;
  ekle: (varyantId: number, adet: number, enFazla: number) => boolean;
  adetAyarla: (varyantId: number, adet: number) => void;
  cikar: (varyantId: number) => void;
  bosalt: () => void;
};
const Baglam = createContext<Deger | null>(null);
const ANAHTAR = 'etiket-sepet';

function oku(): SepetKalemi[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(ANAHTAR) ?? '[]');
    if (!Array.isArray(v)) return [];
    return v.filter((k): k is SepetKalemi => Number.isInteger(k?.varyant_id) && Number.isInteger(k?.adet) && k.adet > 0);
  } catch {
    return [];
  }
}

export function SepetSaglayici({ children }: { children: ReactNode }) {
  const [kalemler, setKalemler] = useState<SepetKalemi[]>(oku);

  useEffect(() => localStorage.setItem(ANAHTAR, JSON.stringify(kalemler)), [kalemler]);
  useEffect(() => {
    const dinle = (e: StorageEvent) => {
      if (e.key === ANAHTAR) setKalemler(oku());
    };
    window.addEventListener('storage', dinle);
    return () => window.removeEventListener('storage', dinle);
  }, []);

  const deger = useMemo<Deger>(() => ({
    kalemler,
    toplamAdet: kalemler.reduce((t, k) => t + k.adet, 0),
    // BR-26: aynı beden ve renkten sınırı aşan ekleme yapılmaz.
    ekle: (varyant_id, adet, enFazla) => {
      const mevcut = kalemler.find((k) => k.varyant_id === varyant_id)?.adet ?? 0;
      if (mevcut + adet > enFazla) return false;
      setKalemler([...kalemler.filter((k) => k.varyant_id !== varyant_id), { varyant_id, adet: mevcut + adet }]);
      return true;
    },
    adetAyarla: (varyant_id, adet) => setKalemler((l) => l.map((k) => (k.varyant_id === varyant_id ? { ...k, adet: Math.max(1, adet) } : k))),
    cikar: (varyant_id) => setKalemler((l) => l.filter((k) => k.varyant_id !== varyant_id)),
    bosalt: () => setKalemler([]),
  }), [kalemler]);

  return <Baglam.Provider value={deger}>{children}</Baglam.Provider>;
}

export function useSepet() {
  const d = useContext(Baglam);
  if (!d) throw new Error('SepetSaglayici eksik');
  return d;
}
