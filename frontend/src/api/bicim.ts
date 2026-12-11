const tlBicim = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const tl = (n: number) => `${tlBicim.format(n)} ₺`;
export const yuzde = (n: number) => `%${tlBicim.format(n * 100)}`;
export const sayi = (n: number) => tlBicim.format(n);

export const tarih = (t: string | Date | null) =>
  t ? new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const tarihSaat = (t: string | Date | null) =>
  t ? new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

export const kalanGun = (t: string | Date) => Math.max(0, Math.ceil((new Date(t).getTime() - Date.now()) / 86_400_000));

/** K7QXM29P4TRA → K7QX-M29P-4TRA */
export const kodGoster = (kod: string) => kod.replace(/(.{4})(?=.)/g, '$1-');

export const SIPARIS_DURUMU: Record<string, string> = {
  ODENDI: 'Hazırlanıyor', KARGODA: 'Kargoda', TESLIM_EDILDI: 'Teslim edildi', TAMAMLANDI: 'Tamamlandı',
  IADE_SURECINDE: 'İade sürecinde', IADE_EDILDI: 'İade edildi', IPTAL: 'İptal edildi',
};

export const ROL_ADI: Record<string, string> = { UYE: 'Üye', KATALOG: 'Katalog Yöneticisi', DEPO: 'Depo Görevlisi', ADMIN: 'Admin' };
