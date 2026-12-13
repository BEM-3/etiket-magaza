import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { ortam } from '../ortam.js';

export type MagazaOturumu = {
  tip: 'MAGAZA';
  alici_id: number;
  adres: string;
  kalemler: { varyant_id: number; adet: number; birim_fiyat: number }[];
  tutar: number;
  kargo: number;
};

export type IkinciElOturumu = {
  tip: 'IKINCI_EL';
  alici_id: number;
  ilan_id: number;
  /** Rezervasyonu yapan alıcıyı ilana bağlar; ilandaki rezerve_bitis ile birebir eşleşmelidir. */
  rezerve_bitis: string;
  tutar: number;
  kargo: number;
};

export type OdemeOturumu = MagazaOturumu | IkinciElOturumu;

/** Harici ödeme servisinin arayüzü. Kart bilgisi hiçbir zaman bu sisteme gelmez (NFR-10). */
export interface PaymentProvider {
  /** Ödeme oturumu açar; alıcı dönen belirteçle ödeme sayfasına yönlendirilir. */
  oturumAc(oturum: OdemeOturumu, sureSaniye: number): string;
  /** Servisten gelen ödeme sonucunu doğrular. Geçersizse null. */
  oturumOku(belirtec: string): { oturum: OdemeOturumu; ref: string } | null;
  iadeEt(ref: string, tutar: number): Promise<void>;
}

/** Yerel demo: oturum imzalı bir belirteçte tutulur, gerçek tahsilat yapılmaz. */
export class MockPaymentProvider implements PaymentProvider {
  readonly iadeler: { ref: string; tutar: number }[] = [];

  oturumAc(oturum: OdemeOturumu, sureSaniye: number) {
    return jwt.sign({ oturum }, ortam.JWT_GIZLI, {
      audience: 'odeme',
      jwtid: `MOCK-${randomUUID()}`,
      expiresIn: Math.ceil(sureSaniye),
    });
  }

  oturumOku(belirtec: string) {
    try {
      const p = jwt.verify(belirtec, ortam.JWT_GIZLI, { audience: 'odeme' }) as jwt.JwtPayload & { oturum: OdemeOturumu };
      return { oturum: p.oturum, ref: p.jti! };
    } catch {
      return null;
    }
  }

  async iadeEt(ref: string, tutar: number) {
    this.iadeler.push({ ref, tutar });
    console.info(`[mock ödeme] iade ${ref}: ${tutar} TL`);
  }
}

export const odemeServisi = new MockPaymentProvider();
