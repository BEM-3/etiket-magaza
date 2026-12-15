import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ROL_ADI } from '../api/bicim';
import type { Rol } from '../api/istemci';
import { ANA_SAYFA, useOturum } from '../auth/oturum';
import { Rozet } from './arayuz';
import { useSepet } from './sepet';

const MENU: Record<Rol, [string, string][]> = {
  UYE: [['/siparislerim', 'Siparişlerim'], ['/gardirop', 'Gardırobum'], ['/ilanlarim', 'İlanlarım']],
  KATALOG: [['/katalog', 'Katalog'], ['/panel', 'Raporlar']],
  DEPO: [['/depo', 'Depo'], ['/panel', 'Raporlar']],
  ADMIN: [['/admin', 'Panel'], ['/admin/uyusmazliklar', 'Uyuşmazlıklar'], ['/admin/kullanicilar', 'Kullanıcılar'], ['/admin/parametreler', 'Parametreler']],
};

function Arama() {
  const [sorgu] = useSearchParams();
  const { pathname } = useLocation();
  const git = useNavigate();
  const [q, setQ] = useState('');
  const gecerli = pathname === '/' ? (sorgu.get('q') ?? '') : '';
  useEffect(() => { setQ(gecerli); }, [gecerli]);
  return (
    <form
      role="search"
      className="order-last w-full sm:order-none sm:w-auto sm:max-w-xs sm:flex-1"
      onSubmit={(e) => {
        e.preventDefault();
        const p = new URLSearchParams(pathname === '/' ? sorgu : undefined);
        if (q.trim()) p.set('q', q.trim());
        else p.delete('q');
        p.delete('sayfa');
        git(`/?${p}`);
      }}
    >
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ürün ara" aria-label="Ürün ara" className="girdi min-h-10!" />
    </form>
  );
}

export function Duzen() {
  const { kullanici, cikisYap } = useOturum();
  const { toplamAdet } = useSepet();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  const bag = ({ isActive }: { isActive: boolean }) => `py-2 ${isActive ? 'font-semibold underline decoration-dikis decoration-2 underline-offset-8' : 'hover:text-dikis'}`;
  const uyeMi = !kullanici || kullanici.rol === 'UYE';

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#icerik" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-murekkep focus:p-3 focus:text-white">İçeriğe geç</a>
      <header className="border-b bg-yuzey">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <Link to={kullanici ? ANA_SAYFA[kullanici.rol] : '/'} className="dikisli border-murekkep! px-3 py-1 font-baslik text-lg font-bold tracking-wide">ETİKET</Link>
          {uyeMi && <Arama />}
          <nav className="ml-auto flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.95rem]" aria-label="Ana menü">
            {kullanici && MENU[kullanici.rol].map(([to, ad]) => <NavLink key={to} to={to} end className={bag}>{ad}</NavLink>)}
            {uyeMi && <NavLink to="/sepet" className={bag}>Sepet{toplamAdet > 0 && ` (${toplamAdet})`}</NavLink>}
            {kullanici ? (
              <>
                <span className="flex items-center gap-2 text-ikincil">{kullanici.ad} <Rozet>{ROL_ADI[kullanici.rol]}</Rozet></span>
                <button onClick={() => cikisYap()} className="py-2 hover:text-dikis">Çıkış yap</button>
              </>
            ) : (
              <>
                <NavLink to="/giris" className={bag}>Giriş yap</NavLink>
                <Link to="/kayit" className="rounded-md bg-murekkep px-4 py-2 font-medium text-white hover:bg-dikis">Üye ol</Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main id="icerik" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>
      <footer className="border-t">
        <p className="mx-auto max-w-7xl px-4 py-6 text-sm text-ikincil sm:px-6">
          Etiket, Yazılım Lab I dersi için hazırlanmış bir demodur. Gerçek satış, ödeme ve kargo yapılmaz.
        </p>
      </footer>
    </div>
  );
}
