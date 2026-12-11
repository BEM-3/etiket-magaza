import { Route, Routes } from 'react-router';
import { BagButon, Bos } from './components/arayuz';
import { Duzen } from './components/Duzen';
import { Giris, Kayit } from './pages/Kimlik';


export default function App() {
  return (
    <Routes>
      <Route element={<Duzen />}>
        <Route index element={<Bos>Ürünler yakında burada listelenecek.</Bos>} />
        <Route path="giris" element={<Giris />} />
        <Route path="kayit" element={<Kayit />} />
        <Route path="*" element={<Bos eylem={<BagButon to="/">Ana sayfaya dön</BagButon>}>Aradığınız sayfa bulunamadı.</Bos>} />
      </Route>
    </Routes>
  );
}
