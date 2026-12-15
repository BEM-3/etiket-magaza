// W10 — FR-42
import { BagButon } from '../components/arayuz';
import { DonemPanosu } from '../components/Pano';

export default function AdminPanel() {
  return (
    <>
      <DonemPanosu ust baslik="Yönetim paneli" />
      <div className="mt-6 flex flex-wrap gap-3">
        <BagButon to="/admin/uyusmazliklar">Uyuşmazlıkları incele</BagButon>
        <BagButon to="/admin/kullanicilar" tur="ikincil">Personel ve üyeler</BagButon>
        <BagButon to="/admin/parametreler" tur="ikincil">Sistem parametreleri</BagButon>
      </div>
    </>
  );
}
