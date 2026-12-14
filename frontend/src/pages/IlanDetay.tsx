// W2 — FR-21, FR-32, BR-22, BR-30, NFR-12
import { useNavigate, useParams } from 'react-router';
import { tl } from '../api/bicim';
import { api, useVeri } from '../api/istemci';
import { useOturum } from '../auth/oturum';
import { BagButon, Buton, Dogrulandi, Galeri, Hata, Not, useMesgul, Yukleniyor } from '../components/arayuz';
import { useBildirim } from '../components/bildirim';

type Ilan = {
  ilan_id: number; ad: string; urun_id: number | null; kategori: string; kumas: string; beden: string; renk: string; fiyat: number; katalog_fiyati: number;
  durum: { ad: string; tanim: string }; aciklama: string; ilan_durumu: string; gorseller: string[]; satici: string; satici_satis_sayisi: number;
  sahibi_mi: boolean; kargo_ucreti: number; rezervasyon_dakika: number;
};

export default function IlanDetay() {
  const { id } = useParams();
  const { veri: i, hata, yenile } = useVeri<Ilan>(`/ilanlar/${id}`);
  const { kullanici } = useOturum();
  const git = useNavigate();
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();

  if (hata) return <Hata mesaj={hata} />;
  if (!i) return <Yukleniyor />;

  const satinAl = () => calistir(async () => {
    if (!kullanici) return git('/giris', { state: { donus: `/ikinci-el/${id}`, mesaj: 'Satın almak için giriş yapın.' } });
    try {
      const { data } = await api.post(`/ilanlar/${id}/satin-al`);
      sessionStorage.setItem('etiket-odeme', data.odeme_belirteci);
      sessionStorage.setItem('etiket-odeme-ilan', JSON.stringify({ ilan: i.ilan_id, uye: kullanici.kullanici_id, bitis: data.rezerve_bitis }));
      git('/odeme');
    } catch (e) {
      bildirim.hata(e);
      yenile();
    }
  });

  // Ödeme sayfasından geri dönen alıcı, kendi rezervasyonuyla devam edebilir.
  const rezervasyon = JSON.parse(sessionStorage.getItem('etiket-odeme-ilan') ?? 'null') as { ilan: number; uye: number; bitis: string } | null;
  const benimRezervasyonum = i.ilan_durumu === 'REZERVE' && sessionStorage.getItem('etiket-odeme') !== null && rezervasyon?.ilan === i.ilan_id
    && rezervasyon.uye === kullanici?.kullanici_id && new Date(rezervasyon.bitis) > new Date();

  const fark = Math.round((1 - i.fiyat / i.katalog_fiyati) * 100);
  const satir = (ad: string, deger: React.ReactNode) => (
    <div className="grid grid-cols-[8rem_1fr] gap-3 py-2.5"><dt className="text-ikincil">{ad}</dt><dd>{deger}</dd></div>
  );

  return (
    <div className="grid gap-8 md:grid-cols-2 lg:gap-14">
      <Galeri gorseller={i.gorseller} alt={i.ad} />
      <div className="space-y-6">
        <div>
          <p className="text-ikincil">İkinci el, {i.kategori}</p>
          <h1 className="text-3xl font-semibold">{i.ad}</h1>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-3 text-2xl">
            <span className="font-semibold tabular-nums">{tl(i.fiyat)}</span>
            {fark > 0 && <span className="text-base text-ikincil">Yeni fiyatı {tl(i.katalog_fiyati)}, %{fark} daha uygun</span>}
          </p>
        </div>
        <div className="dikisli bg-dikis-acik/50 p-4">
          <Dogrulandi uzun />
          <p className="mt-2 text-[0.95rem]">Bu parça mağazamızdan satın alındı ve satıcısı ürünün etiket kodunu girerek elinde olduğunu kanıtladı. Teslim aldığınızda aynı kodu siz gireceksiniz; kod eşleşmeden ödemeniz satıcıya geçmez.</p>
        </div>
        <dl className="divide-y border-y">
          {satir('Durum', <>{i.durum.ad} <span className="text-ikincil">({i.durum.tanim.toLocaleLowerCase('tr-TR')})</span></>)}
          {satir('Beden / renk', `${i.beden} / ${i.renk}`)}
          {satir('Kumaş', i.kumas)}
          {satir('Satıcı', <>{i.satici} <span className="text-ikincil">({i.satici_satis_sayisi} tamamlanmış satış)</span></>)}
          {satir('Kargo', tl(i.kargo_ucreti))}
        </dl>
        <div><h2 className="mb-1 font-semibold">Satıcının açıklaması</h2><p className="max-w-prose whitespace-pre-line">{i.aciklama}</p></div>

        {i.sahibi_mi ? (
          <BagButon to="/ilanlarim" tur="ikincil" className="w-full sm:w-64">Düzenle</BagButon>
        ) : i.ilan_durumu === 'SATILDI' ? (
          <Not tur="notr">Bu ürün satıldı.</Not>
        ) : kullanici && kullanici.rol !== 'UYE' ? (
          <Not tur="notr">Personel hesaplarıyla satın alma yapılamaz.</Not>
        ) : benimRezervasyonum ? (
          <BagButon to="/odeme" className="w-full sm:w-64">Ödemeye devam et</BagButon>
        ) : (
          <div>
            {i.ilan_durumu === 'REZERVE' && <div className="mb-3"><Not>Bu ilan şu anda başka bir ödeme için ayrılmış. Ödeme tamamlanmazsa yeniden satışa açılır.</Not></div>}
            <Buton className="w-full sm:w-64" onClick={satinAl} disabled={mesgul || i.ilan_durumu === 'REZERVE'}>Satın al</Buton>
            <p className="mt-2 text-sm text-ikincil">İlan, ödemeniz için {i.rezervasyon_dakika} dakika ayrılır.</p>
          </div>
        )}
      </div>
    </div>
  );
}
