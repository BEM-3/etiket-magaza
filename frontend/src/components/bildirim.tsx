import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { hataOku } from '../api/istemci';

type Mesaj = { id: number; metin: string; hata: boolean };
type Deger = { basari: (metin: string) => void; hata: (e: unknown) => void };
const Baglam = createContext<Deger | null>(null);

export function BildirimSaglayici({ children }: { children: ReactNode }) {
  const [mesajlar, setMesajlar] = useState<Mesaj[]>([]);
  const sayac = useRef(0);

  const goster = useCallback((metin: string, hata: boolean) => {
    const id = ++sayac.current;
    setMesajlar((m) => [...m.slice(-2), { id, metin, hata }]);
    setTimeout(() => setMesajlar((m) => m.filter((x) => x.id !== id)), hata ? 8000 : 4500);
  }, []);

  const deger = useMemo(
    () => ({
      basari: (metin: string) => goster(metin, false),
      hata: (e: unknown) => goster(typeof e === 'string' ? e : hataOku(e).mesaj, true),
    }),
    [goster],
  );

  return (
    <Baglam.Provider value={deger}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2" aria-live="polite">
        {mesajlar.map((m) => (
          <div
            key={m.id}
            role={m.hata ? 'alert' : 'status'}
            className={`pointer-events-auto flex max-w-lg items-start gap-4 rounded-md px-4 py-3 text-sm text-white shadow-lg ${m.hata ? 'bg-hata' : 'bg-murekkep'}`}
          >
            <span>{m.metin}</span>
            <button className="opacity-80 hover:opacity-100" onClick={() => setMesajlar((l) => l.filter((x) => x.id !== m.id))} aria-label="Bildirimi kapat">✕</button>
          </div>
        ))}
      </div>
    </Baglam.Provider>
  );
}

export function useBildirim() {
  const d = useContext(Baglam);
  if (!d) throw new Error('BildirimSaglayici eksik');
  return d;
}
