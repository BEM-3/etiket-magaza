// Birden fazla modülün ve zamanlanmış işlerin paylaştığı para/sahiplik adımları.
// Hepsi çağıranın transaction'ı içinde çalışır (NFR-15).
import { Prisma } from '@prisma/client';
import type { Islem } from '../db.js';
import { db } from '../db.js';
import { parametre } from './parametre.js';

/** Satırı transaction sonuna kadar kilitler; eşzamanlı istekler sıraya girer. */
export async function kilitle(tx: Islem, tablo: 'siparis' | 'ilan' | 'kullanici' | 'urun_birimi' | 'iade_talebi', id: number) {
  const anahtar = { siparis: 'siparis_id', ilan: 'ilan_id', kullanici: 'kullanici_id', urun_birimi: 'birim_id', iade_talebi: 'iade_id' }[tablo];
  await tx.$queryRaw(Prisma.sql`SELECT 1 FROM ${Prisma.raw(`"${tablo}"`)} WHERE ${Prisma.raw(`"${anahtar}"`)} = ${id} FOR UPDATE`);
}

export const islemBaslat = <T>(is: (tx: Islem) => Promise<T>) => db.$transaction(is, { maxWait: 10_000, timeout: 20_000 });

/** BR-27: satılabilir stok = depodaki parça − ödenmiş ama parçası bağlanmamış kalem. */
export async function satilabilirStok(varyantIdler: number[], istemci: Islem = db): Promise<Map<number, number>> {
  const [depoda, ayrilan] = await Promise.all([
    istemci.urunBirimi.groupBy({
      by: ['varyant_id'],
      where: { varyant_id: { in: varyantIdler }, birim_durumu: 'DEPODA' },
      _count: true,
    }),
    istemci.siparisKalemi.groupBy({
      by: ['varyant_id'],
      where: {
        varyant_id: { in: varyantIdler },
        birim_id: null,
        siparis: { siparis_tipi: 'MAGAZA', siparis_durumu: 'ODENDI' },
      },
      _count: true,
    }),
  ]);
  const sonuc = new Map(varyantIdler.map((id) => [id, 0]));
  for (const d of depoda) sonuc.set(d.varyant_id, d._count);
  for (const a of ayrilan) sonuc.set(a.varyant_id, Math.max(0, sonuc.get(a.varyant_id)! - a._count));
  return sonuc;
}

/** Yayındaki ilanları kaldırır; parçalar "müşteride" durumuna döner (BR-17). */
export async function aktifIlanlariKaldir(tx: Islem, saticiId: number) {
  const ilanlar = await tx.ilan.findMany({
    where: { satici_id: saticiId, ilan_durumu: 'YAYINDA' },
    select: { ilan_id: true, birim_id: true },
  });
  for (const i of ilanlar) {
    const { count } = await tx.ilan.updateMany({
      where: { ilan_id: i.ilan_id, ilan_durumu: 'YAYINDA' },
      data: { ilan_durumu: 'KALDIRILDI' },
    });
    if (count) await tx.urunBirimi.update({ where: { birim_id: i.birim_id }, data: { birim_durumu: 'MUSTERIDE' } });
  }
}

/** Rezervasyonu biten veya siparişi iptal olan ilanı yayına döndürür. Satıcı askıdaysa ilan kaldırılır (BR-17). */
export async function ilaniYayinaDondur(tx: Islem, ilanId: number) {
  const ilan = await tx.ilan.findUniqueOrThrow({
    where: { ilan_id: ilanId },
    select: { birim_id: true, satici: { select: { hesap_durumu: true } } },
  });
  const aktif = ilan.satici.hesap_durumu === 'AKTIF';
  await tx.ilan.update({
    where: { ilan_id: ilanId },
    data: { ilan_durumu: aktif ? 'YAYINDA' : 'KALDIRILDI', rezerve_bitis: null },
  });
  await tx.urunBirimi.update({
    where: { birim_id: ilan.birim_id },
    data: { birim_durumu: aktif ? 'ILANDA' : 'MUSTERIDE' },
  });
}

/** FR-41, BR-17: uyarı yazar; eşikte hesabı askıya alır. */
export async function uyariYaz(tx: Islem, kullaniciId: number): Promise<{ uyari: number; askida: boolean }> {
  const k = await tx.kullanici.update({
    where: { kullanici_id: kullaniciId },
    data: { uyari_sayisi: { increment: 1 } },
    select: { uyari_sayisi: true, hesap_durumu: true },
  });
  const askida = k.uyari_sayisi >= (await parametre('UYARI_ASKI_ESIGI', tx));
  if (askida && k.hesap_durumu === 'AKTIF') {
    await tx.kullanici.update({ where: { kullanici_id: kullaniciId }, data: { hesap_durumu: 'ASKIDA' } });
    await aktifIlanlariKaldir(tx, kullaniciId);
  }
  return { uyari: k.uyari_sayisi, askida };
}

/** FR-35, BR-18: ödeme SERBEST, sipariş TAMAMLANDI, parça alıcının. Sipariş satırı kilitlenmiş olmalıdır. */
export async function teslimatiOnayla(tx: Islem, siparisId: number, simdi = new Date()) {
  const s = await tx.siparis.update({
    where: { siparis_id: siparisId },
    data: { siparis_durumu: 'TAMAMLANDI', onay_tarihi: simdi },
    include: { kalemler: true },
  });
  await tx.odeme.update({ where: { siparis_id: siparisId }, data: { odeme_durumu: 'SERBEST', serbest_tarihi: simdi } });
  for (const k of s.kalemler) {
    await tx.urunBirimi.update({
      where: { birim_id: k.birim_id! },
      data: { sahip_id: s.alici_id, birim_durumu: 'MUSTERIDE' },
    });
  }
  // Doğru koddan önceki hatalı denemelerin taslak kaydı kapatılır (silinmez, NFR-14).
  await tx.iadeTalebi.updateMany({
    where: { siparis_id: siparisId, iade_durumu: 'ACIK', iade_tipi: 'KOD_UYUSMAZLIGI' },
    data: { iade_durumu: 'REDDEDILDI', gerekce: 'Teslimat sonradan onaylandı; uyuşmazlık açılmadı.' },
  });
  return s;
}

/**
 * BR-14/BR-16: "alıcı haklı" kararında ürün satıcıya dönünce ödeme iade edilir,
 * satıcıya uyarı yazılır ve iade kargo ücreti kesinti olarak kaydedilir.
 * VARSAYIM: kesinti, iade edilen ödeme kaydında tutulur; hakedişten düşülmesi FR-47 ile yapılacak (acik-sorular.md S-15).
 */
export async function aliciHakliIadesiniTamamla(tx: Islem, iadeId: number, saticiKodOnayi: boolean | null) {
  const iade = await tx.iadeTalebi.findUniqueOrThrow({
    where: { iade_id: iadeId },
    include: { kalem: true, siparis: { include: { odeme: true } } },
  });
  const { siparis } = iade;
  const odeme = siparis.odeme!;
  const iadeTutari = odeme.tutar.add(odeme.kargo_ucreti);
  await tx.odeme.update({
    where: { odeme_id: odeme.odeme_id },
    data: { odeme_durumu: 'IADE_EDILDI', kesinti_tutari: await parametre('KARGO_UCRETI_IKINCI_EL', tx) },
  });
  await tx.siparis.update({ where: { siparis_id: siparis.siparis_id }, data: { siparis_durumu: 'IADE_EDILDI' } });
  await tx.iadeTalebi.update({
    where: { iade_id: iadeId },
    data: { iade_durumu: 'ONAYLANDI', iade_tutari: iadeTutari, satici_kod_onayi: saticiKodOnayi },
  });
  await tx.urunBirimi.update({
    where: { birim_id: iade.kalem.birim_id! },
    data: { birim_durumu: 'MUSTERIDE', sahip_id: siparis.satici_id },
  });
  const uyari = await uyariYaz(tx, siparis.satici_id!);
  return { siparis, ref: odeme.odeme_servis_ref, iadeTutari: iadeTutari.toNumber(), uyari };
}
