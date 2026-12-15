// W6 — FR-33, FR-39 (BR-14 dalı), FR-42, FR-43
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { SIPARIS_DURUMU, tarihSaat, tl } from '../api/bicim';
import { api, useVeri } from '../api/istemci';
import { Alan, BagButon, Bos, Buton, Hata, KodAlani, kodTamam, Kutu, Not, Ozet, Pencere, Rozet, SayfaBasligi, useMesgul, Yukleniyor } from '../components/arayuz';
import { useBildirim } from '../components/bildirim';
import { DonemPanosu } from '../components/Pano';
import { SaticiProfili } from './IlanVer';

type PanelVeri = {
  ozet: { aktif_ilan: number; tamamlanan_satis: number; emanetteki: number; bekleyen_hakedis: number; odenen_hakedis: number; uyari_sayisi: number };
  ilanlar: { ilan_id: number; ad: string; beden: string; renk: string; durum: string; fiyat: number; min_fiyat: number; max_fiyat: number; net: number; ilan_durumu: string; fiyat_degisebilir: string | null }[];
  satislar: { siparis_id: number; siparis_durumu: string; ad: string; beden: string; renk: string; alici: string; teslimat_adresi: string | null; kargo_takip_no: string | null; son_kargo_tarihi: string | null; odeme: { tutar: number; satici_net: number; odeme_durumu: string } }[];
  iadeler: { iade_id: number; siparis_id: number; ad: string; iade_kargo_takip_no: string | null; urun_teslim_tarihi: string | null; son_kod_tarihi: string | null }[];
};
type Ilan = PanelVeri['ilanlar'][number];

function KargoFormu({ s, bitti }: { s: PanelVeri['satislar'][number]; bitti: () => void }) {
  const [no, setNo] = useState('');
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();
  const gonder = (e: FormEvent) => {
    e.preventDefault();
    void calistir(async () => {
      try {
        bildirim.basari((await api.post(`/satici/siparisler/${s.siparis_id}/kargo`, { takip_no: no })).data.mesaj);
        bitti();
      } catch (x) {
        bildirim.hata(x);
      }
    });
  };
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-60 flex-1">
          <p className="font-medium">{s.ad} <span className="font-normal text-ikincil">{s.beden} / {s.renk}</span></p>
          <p className="text-sm text-ikincil">Alıcı: {s.alici}</p>
          <p className="text-sm text-ikincil">{s.teslimat_adresi}</p>
          <p className="text-sm text-uyari">Son kargo tarihi: {tarihSaat(s.son_kargo_tarihi)}</p>
        </div>
        <form onSubmit={gonder} className="flex flex-wrap gap-2">
          <input className="girdi w-44!" value={no} onChange={(e) => setNo(e.target.value)} placeholder="Kargo takip no" aria-label={`${s.ad} kargo takip numarası`} />
          <Buton type="submit" disabled={mesgul || no.trim().length < 6}>Kargoya verdim</Buton>
        </form>
      </div>
    </li>
  );
}

function IadeFormu({ i, bitti }: { i: PanelVeri['iadeler'][number]; bitti: () => void }) {
  const [kod, setKod] = useState('');
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();
  const gonder = (e: FormEvent) => {
    e.preventDefault();
    void calistir(async () => {
      try {
        bildirim.basari((await api.post(`/satici/iadeler/${i.iade_id}/kod`, { etiket_kodu: kod })).data.mesaj);
      } catch (x) {
        bildirim.hata(x);
      }
      bitti();
    });
  };
  return (
    <li className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
      <div>
        <p className="font-medium">{i.ad} <span className="font-normal text-ikincil">Sipariş #{i.siparis_id}</span></p>
        <p className="text-sm text-ikincil">{i.urun_teslim_tarihi ? `Kodu ${tarihSaat(i.son_kod_tarihi)} tarihine kadar girin; girmezseniz ödeme alıcıya otomatik iade edilir.` : i.iade_kargo_takip_no ? `Yolda: ${i.iade_kargo_takip_no}` : 'Alıcının ürünü göndermesi bekleniyor.'}</p>
      </div>
      {i.urun_teslim_tarihi && (
        <form onSubmit={gonder} className="flex flex-wrap gap-2">
          <KodAlani deger={kod} degistir={setKod} gizliEtiket etiket="Gelen ürünün etiket kodu" className="w-52" />
          <Buton type="submit" disabled={mesgul || !kodTamam(kod)}>Kodu doğrula</Buton>
        </form>
      )}
    </li>
  );
}

export default function SaticiPaneli() {
  const { veri: p, hata, yenile } = useVeri<PanelVeri>('/satici/panel');
  const profil = useVeri<{ tamam: boolean; iban: string | null; tc: string | null; ilan_kilit_bitis: string | null }>('/satici/profil');
  const [duzenlenen, setDuzenlenen] = useState<Ilan | null>(null);
  const [kaldirilan, setKaldirilan] = useState<Ilan | null>(null);
  const [yeniFiyat, setYeniFiyat] = useState('');
  const bildirim = useBildirim();
  const [mesgul, calistir] = useMesgul();
  if (hata && !p) return <Hata mesaj={hata} yenile={yenile} />;
  if (!p) return <Yukleniyor />;

  const bekleyen = p.satislar.filter((s) => s.siparis_durumu === 'ODENDI');
  const diger = p.satislar.filter((s) => s.siparis_durumu !== 'ODENDI');
  const yap = (is: () => Promise<{ data: { mesaj: string } }>) => calistir(async () => {
    try {
      bildirim.basari((await is()).data.mesaj);
      setDuzenlenen(null);
      setKaldirilan(null);
    } catch (e) {
      bildirim.hata(e);
    }
    yenile();
  });

  return (
    <div className="space-y-6">
      <SayfaBasligi sag={<BagButon to="/ilan-ver">İkinci ele çıkar</BagButon>}>İlanlarım ve satışlarım</SayfaBasligi>
      <Ozet gostergeler={[
        { ad: 'Aktif ilan', deger: p.ozet.aktif_ilan }, { ad: 'Tamamlanan satış', deger: p.ozet.tamamlanan_satis }, { ad: 'Emanetteki tutar', deger: tl(p.ozet.emanetteki) },
        { ad: 'Bekleyen hakediş', deger: tl(p.ozet.bekleyen_hakedis) }, { ad: 'Ödenen hakediş', deger: tl(p.ozet.odenen_hakedis) },
      ]} />
      {p.ozet.uyari_sayisi > 0 && <Not>Hesabınızda {p.ozet.uyari_sayisi} uyarı var. Uyarı sınırına ulaşan hesap askıya alınır.</Not>}
      {bekleyen.length > 0 && <Kutu baslik="Kargolanmayı bekleyen satışlar"><ul className="divide-y">{bekleyen.map((s) => <KargoFormu key={s.siparis_id} s={s} bitti={yenile} />)}</ul></Kutu>}
      {p.iadeler.length > 0 && <Kutu baslik="Geri dönen ürünler"><ul className="divide-y">{p.iadeler.map((i) => <IadeFormu key={i.iade_id} i={i} bitti={yenile} />)}</ul></Kutu>}
      <Kutu baslik="Aktif ilanlar">
        {p.ilanlar.length === 0 ? <Bos>Yayında ilanınız yok.</Bos> : (
          <div className="overflow-x-auto">
            <table className="tablo">
              <thead><tr><th>Ürün</th><th>Fiyat</th><th>Eline geçecek</th><th>Durum</th><th><span className="sr-only">İşlemler</span></th></tr></thead>
              <tbody>
                {p.ilanlar.map((i) => (
                  <tr key={i.ilan_id}>
                    <td><Link to={`/ikinci-el/${i.ilan_id}`} className="font-medium hover:underline">{i.ad}</Link><span className="block text-ikincil">{i.beden} / {i.renk}, {i.durum}</span></td>
                    <td className="tabular-nums">{tl(i.fiyat)}</td>
                    <td className="tabular-nums">{tl(i.net)}</td>
                    <td>{i.ilan_durumu === 'REZERVE' ? <Rozet tur="sari">Ödeme bekleniyor</Rozet> : <Rozet tur="yesil">Yayında</Rozet>}</td>
                    <td className="text-right whitespace-nowrap">
                      {i.ilan_durumu === 'REZERVE' ? <span className="text-ikincil">İşlem yapılamaz</span> : (
                        <><Buton tur="sade" kucuk onClick={() => { setDuzenlenen(i); setYeniFiyat(String(i.fiyat)); }}>Fiyat değiştir</Buton><Buton tur="sade" kucuk onClick={() => setKaldirilan(i)}>Yayından kaldır</Buton></>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Kutu>
      {diger.length > 0 && (
        <Kutu baslik="Satışlar">
          <div className="overflow-x-auto">
            <table className="tablo">
              <thead><tr><th>Sipariş</th><th>Ürün</th><th>Alıcı</th><th>Fiyat</th><th>Net hakediş</th><th>Durum</th></tr></thead>
              <tbody>{diger.map((s) => (
                <tr key={s.siparis_id}>
                  <td>#{s.siparis_id}</td><td>{s.ad}</td><td>{s.alici}</td><td className="tabular-nums">{tl(s.odeme.tutar)}</td><td className="tabular-nums">{tl(s.odeme.satici_net)}</td>
                  <td><Rozet tur={s.siparis_durumu === 'TAMAMLANDI' ? 'yesil' : ['IPTAL', 'IADE_EDILDI'].includes(s.siparis_durumu) ? 'kirmizi' : 'notr'}>{SIPARIS_DURUMU[s.siparis_durumu]}</Rozet></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Kutu>
      )}
      <DonemPanosu baslik="Dönem raporu" />
      {profil.veri && <Kutu baslik="Satıcı profili"><SaticiProfili profil={profil.veri} kaydedildi={profil.yenile} /></Kutu>}

      <Pencere acik={duzenlenen !== null} kapat={() => setDuzenlenen(null)} baslik="Fiyat değiştir">
        {duzenlenen && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void yap(() => api.patch(`/ilanlar/${duzenlenen.ilan_id}/fiyat`, { fiyat: Number(yeniFiyat.replace(',', '.')) })); }}>
            <Alan etiket="Yeni fiyat (₺)" inputMode="decimal" value={yeniFiyat} onChange={(e) => setYeniFiyat(e.target.value)} ipucu={`${tl(duzenlenen.min_fiyat)} ile ${tl(duzenlenen.max_fiyat)} arasında.`} />
            {duzenlenen.fiyat_degisebilir && new Date(duzenlenen.fiyat_degisebilir) > new Date() && <Not>Fiyatı {tarihSaat(duzenlenen.fiyat_degisebilir)} sonrasında değiştirebilirsiniz.</Not>}
            <Buton type="submit" disabled={mesgul}>Fiyatı güncelle</Buton>
          </form>
        )}
      </Pencere>
      <Pencere acik={kaldirilan !== null} kapat={() => setKaldirilan(null)} baslik="İlanı yayından kaldır">
        <p className="mb-4">{kaldirilan?.ad} ilanı kaldırılacak ve parça gardırobunuza dönecek. Yeniden ilan için etiket kodunu tekrar girmeniz gerekir.</p>
        <Buton tur="tehlike" disabled={mesgul} onClick={() => yap(() => api.post(`/ilanlar/${kaldirilan!.ilan_id}/kaldir`))}>Yayından kaldır</Buton>
      </Pencere>
    </div>
  );
}
