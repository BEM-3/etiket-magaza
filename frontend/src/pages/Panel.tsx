// Katalog Yöneticisi ve Depo Görevlisi raporları — FR-42
import { useOturum } from '../auth/oturum';
import { DonemPanosu } from '../components/Pano';

export default function Panel() {
  const { kullanici } = useOturum();
  return <DonemPanosu ust baslik={kullanici?.rol === 'DEPO' ? 'Depo raporları' : 'Katalog raporları'} />;
}
