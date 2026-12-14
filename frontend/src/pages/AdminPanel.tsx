// W10 — FR-42
import { BagButon, SayfaBasligi } from '../components/arayuz';

export default function AdminPanel() {
  return (
    <>
      <SayfaBasligi aciklama="İncelemenizi bekleyen işlere buradan ulaşın.">Yönetim paneli</SayfaBasligi>
      <div className="flex flex-wrap gap-3">
        <BagButon to="/admin/uyusmazliklar">Uyuşmazlıkları incele</BagButon>
        <BagButon to="/admin/kullanicilar" tur="ikincil">Personel ve üyeler</BagButon>
        <BagButon to="/admin/parametreler" tur="ikincil">Sistem parametreleri</BagButon>
      </div>
    </>
  );
}
