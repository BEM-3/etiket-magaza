import type { ReactNode } from 'react';
import { Route, Routes } from 'react-router';
import type { Rol } from './api/istemci';
import { Korumali } from './auth/oturum';
import { BagButon, Bos } from './components/arayuz';
import { Duzen } from './components/Duzen';
import AdminKullanicilar from './pages/AdminKullanicilar';
import AdminPanel from './pages/AdminPanel';
import AdminParametreler from './pages/AdminParametreler';
import AdminUyusmazliklar from './pages/AdminUyusmazliklar';
import AnaSayfa from './pages/AnaSayfa';
import Depo from './pages/Depo';
import Gardirop from './pages/Gardirop';
import { Giris, Kayit } from './pages/Kimlik';
import IlanDetay from './pages/IlanDetay';
import IlanVer from './pages/IlanVer';
import Katalog from './pages/Katalog';
import Odeme from './pages/Odeme';
import Panel from './pages/Panel';
import SaticiPaneli from './pages/SaticiPaneli';
import Sepet from './pages/Sepet';
import Siparislerim from './pages/Siparislerim';
import UrunDetay from './pages/UrunDetay';

const yalniz = (rol: Rol, sayfa: ReactNode) => <Korumali roller={[rol]}>{sayfa}</Korumali>;

export default function App() {
  return (
    <Routes>
      <Route element={<Duzen />}>
        <Route index element={<AnaSayfa />} />
        <Route path="urun/:id" element={<UrunDetay />} />
        <Route path="ikinci-el/:id" element={<IlanDetay />} />
        <Route path="giris" element={<Giris />} />
        <Route path="kayit" element={<Kayit />} />
        <Route path="sepet" element={<Sepet />} />
        <Route path="odeme" element={yalniz('UYE', <Odeme />)} />
        <Route path="siparislerim" element={yalniz('UYE', <Siparislerim />)} />
        <Route path="gardirop" element={yalniz('UYE', <Gardirop />)} />
        <Route path="ilan-ver" element={yalniz('UYE', <IlanVer />)} />
        <Route path="ilanlarim" element={yalniz('UYE', <SaticiPaneli />)} />
        <Route path="katalog" element={yalniz('KATALOG', <Katalog />)} />
        <Route path="depo" element={yalniz('DEPO', <Depo />)} />
        <Route path="panel" element={<Korumali roller={['KATALOG', 'DEPO']}><Panel /></Korumali>} />
        <Route path="admin" element={yalniz('ADMIN', <AdminPanel />)} />
        <Route path="admin/uyusmazliklar" element={yalniz('ADMIN', <AdminUyusmazliklar />)} />
        <Route path="admin/kullanicilar" element={yalniz('ADMIN', <AdminKullanicilar />)} />
        <Route path="admin/parametreler" element={yalniz('ADMIN', <AdminParametreler />)} />
        <Route path="*" element={<Bos eylem={<BagButon to="/">Ana sayfaya dön</BagButon>}>Aradığınız sayfa bulunamadı.</Bos>} />
      </Route>
    </Routes>
  );
}
