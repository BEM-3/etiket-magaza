import { Route, Routes } from 'react-router';
import { BagButon, Bos } from './components/arayuz';
import { Duzen } from './components/Duzen';
import AnaSayfa from './pages/AnaSayfa';
import { Giris, Kayit } from './pages/Kimlik';
import UrunDetay from './pages/UrunDetay';


export default function App() {
  return (
    <Routes>
      <Route element={<Duzen />}>
        <Route index element={<AnaSayfa />} />
        <Route path="urun/:id" element={<UrunDetay />} />
        <Route path="giris" element={<Giris />} />
        <Route path="kayit" element={<Kayit />} />
        <Route path="*" element={<Bos eylem={<BagButon to="/">Ana sayfaya dön</BagButon>}>Aradığınız sayfa bulunamadı.</Bos>} />
      </Route>
    </Routes>
  );
}
