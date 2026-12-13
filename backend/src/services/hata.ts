/** Kullanıcıya gösterilecek, nedeni açıklayan Türkçe hata (NFR-17). */
export class ApiHatasi extends Error {
  constructor(
    public readonly durum: number,
    mesaj: string,
    /** Arayüzün ayırt etmesi gereken durumlar için sabit kod (ör. FERAGAT_GEREKLI). */
    public readonly kod?: string,
    public readonly ek?: Record<string, unknown>,
  ) {
    super(mesaj);
  }
}

export const gecersiz = (mesaj: string, kod?: string, ek?: Record<string, unknown>) =>
  new ApiHatasi(400, mesaj, kod, ek);
export const oturumYok = (mesaj: string) => new ApiHatasi(401, mesaj, 'OTURUM');
export const yetkisiz = (mesaj: string, kod?: string) => new ApiHatasi(403, mesaj, kod);
export const bulunamadi = (mesaj: string) => new ApiHatasi(404, mesaj);
export const cakisma = (mesaj: string, kod?: string, ek?: Record<string, unknown>) =>
  new ApiHatasi(409, mesaj, kod, ek);
