import type { ReactNode } from 'react';
import { Route, Routes } from 'react-router';
import type { Rol } from './api/istemci';
import { Korumali } from './auth/oturum';
import { BagButon, Bos } from './components/arayuz';
import { Duzen } from './components/Duzen';
import AnaSayfa from './pages/AnaSayfa';
import Depo from './pages/Depo';
import { Giris, Kayit } from './pages/Kimlik';
import Katalog from './pages/Katalog';
import UrunDetay from './pages/UrunDetay';

const yalniz = (rol: Rol, sayfa: ReactNode) => <Korumali roller={[rol]}>{sayfa}</Korumali>;

export default function App() {
  return (
    <Routes>
      <Route element={<Duzen />}>
        <Route index element={<AnaSayfa />} />
        <Route path="urun/:id" element={<UrunDetay />} />
        <Route path="giris" element={<Giris />} />
        <Route path="kayit" element={<Kayit />} />
        <Route path="katalog" element={yalniz('KATALOG', <Katalog />)} />
        <Route path="depo" element={yalniz('DEPO', <Depo />)} />
        <Route path="*" element={<Bos eylem={<BagButon to="/">Ana sayfaya dön</BagButon>}>Aradığınız sayfa bulunamadı.</Bos>} />
      </Route>
    </Routes>
  );
}
