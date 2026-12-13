import axios, { AxiosError } from 'axios';
import { useCallback, useEffect, useState } from 'react';

const ANAHTAR = 'etiket-oturum';

export type Rol = 'UYE' | 'KATALOG' | 'DEPO' | 'ADMIN';
export type Kullanici = { kullanici_id: number; ad: string; soyad: string; eposta: string; rol: Rol };
export type Oturum = { kullanici: Kullanici; belirtec: string; bitis: string };

export function oturumOku(): Oturum | null {
  try {
    const o = JSON.parse(localStorage.getItem(ANAHTAR) ?? 'null') as Oturum | null;
    return o && new Date(o.bitis) > new Date() ? o : null;
  } catch {
    return null;
  }
}

export function oturumYaz(o: Oturum | null) {
  if (o) localStorage.setItem(ANAHTAR, JSON.stringify(o));
  else localStorage.removeItem(ANAHTAR);
}

export const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((ayar) => {
  const o = oturumOku();
  if (o) ayar.headers.Authorization = `Bearer ${o.belirtec}`;
  return ayar;
});

/** Oturum geçersizleştiğinde (401 veya askı) oturum sağlayıcısına haber verir. */
export const oturumBitti = new EventTarget();

api.interceptors.response.use(undefined, (hata: AxiosError<{ mesaj?: string; kod?: string }>) => {
  const { status, data } = hata.response ?? {};
  const girisDenemesi = hata.config?.url?.startsWith('/kimlik/giris');
  if (!girisDenemesi && (status === 401 || (status === 403 && data?.kod === 'ASKIDA'))) {
    oturumBitti.dispatchEvent(new CustomEvent('bitti', { detail: data?.mesaj }));
  }
  return Promise.reject(hata);
});

export type ApiHata = { mesaj: string; kod?: string; alan?: string; [k: string]: unknown };

export function hataOku(e: unknown): ApiHata {
  if (axios.isAxiosError(e)) {
    if (e.response?.data?.mesaj) return e.response.data as ApiHata;
    if (!e.response) return { mesaj: 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.' };
  }
  return { mesaj: 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.' };
}

/** Bir adresi yükler; adres değişince yeniden yükler. Eski yanıtlar yok sayılır. */
export function useVeri<T>(adres: string | null) {
  const [durum, setDurum] = useState<{ adres: string | null; veri?: T; hata?: string }>({ adres: null });
  const [surum, setSurum] = useState(0);

  useEffect(() => {
    if (!adres) return;
    const iptal = new AbortController();
    api.get<T>(adres, { signal: iptal.signal })
      .then((r) => setDurum({ adres, veri: r.data }))
      .catch((e) => {
        if (!iptal.signal.aborted) setDurum((d) => ({ adres, veri: d.adres === adres ? d.veri : undefined, hata: hataOku(e).mesaj }));
      });
    return () => iptal.abort();
  }, [adres, surum]);

  const yenile = useCallback(() => setSurum((s) => s + 1), []);
  const guncel = durum.adres === adres;
  return { veri: guncel ? durum.veri : undefined, hata: guncel ? durum.hata : undefined, yukleniyor: Boolean(adres) && !guncel, yenile };
}
