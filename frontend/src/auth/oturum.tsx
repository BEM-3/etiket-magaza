import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { oturumBitti, oturumOku, oturumYaz, type Kullanici, type Oturum, type Rol } from '../api/istemci';

type Deger = { kullanici: Kullanici | null; girisYap: (o: Oturum) => void; cikisYap: (mesaj?: string) => void };
const Baglam = createContext<Deger | null>(null);

/** FR-03: giriş sonrası rolün ana sayfası. */
export const ANA_SAYFA: Record<Rol, string> = { UYE: '/', KATALOG: '/katalog', DEPO: '/depo', ADMIN: '/admin' };

export function OturumSaglayici({ children }: { children: ReactNode }) {
  const [oturum, setOturum] = useState<Oturum | null>(oturumOku);
  const git = useNavigate();

  const girisYap = useCallback((o: Oturum) => {
    oturumYaz(o);
    setOturum(o);
  }, []);

  const cikisYap = useCallback((mesaj?: string) => {
    oturumYaz(null);
    setOturum(null);
    if (mesaj) git('/giris', { state: { mesaj, donus: window.location.pathname + window.location.search } });
    else git('/');
  }, [git]);

  useEffect(() => {
    const dinle = (e: Event) => {
      if (oturumOku()) cikisYap((e as CustomEvent<string>).detail ?? 'Lütfen yeniden giriş yapın.');
    };
    oturumBitti.addEventListener('bitti', dinle);
    return () => oturumBitti.removeEventListener('bitti', dinle);
  }, [cikisYap]);

  // NFR-07: süre dolunca istek beklemeden giriş sayfasına yönlendirilir.
  useEffect(() => {
    if (!oturum) return;
    const z = setTimeout(
      () => cikisYap('Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.'),
      Math.max(0, new Date(oturum.bitis).getTime() - Date.now()),
    );
    return () => clearTimeout(z);
  }, [oturum, cikisYap]);

  const deger = useMemo(() => ({ kullanici: oturum?.kullanici ?? null, girisYap, cikisYap }), [oturum, girisYap, cikisYap]);
  return <Baglam.Provider value={deger}>{children}</Baglam.Provider>;
}

export function useOturum() {
  const d = useContext(Baglam);
  if (!d) throw new Error('OturumSaglayici eksik');
  return d;
}

export function Korumali({ roller, children }: { roller: Rol[]; children: ReactNode }) {
  const { kullanici } = useOturum();
  const konum = useLocation();
  if (!kullanici) return <Navigate to="/giris" replace state={{ donus: konum.pathname + konum.search }} />;
  if (!roller.includes(kullanici.rol)) return <Navigate to={ANA_SAYFA[kullanici.rol]} replace />;
  return children;
}
