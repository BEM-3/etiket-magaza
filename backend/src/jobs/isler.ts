// Zamanlanmış işler. Her iş, kayıtları tek tek kilitleyip koşulu yeniden kontrol eder;
// aynı anda iki kez çalışması veya bir kayıtta hata alması diğerlerini etkilemez.
import { db } from '../db.js';
import { bildir } from '../services/eposta.js';
import { ilaniYayinaDondur, islemBaslat, kilitle, uyariYaz } from '../services/islemler.js';
import { odemeServisi } from '../services/odeme.js';
import { parametre, resmiTatiller } from '../services/parametre.js';
import { ekle, GUN, isGunuSonu } from '../services/zaman.js';

async function herBiri(idler: number[], is: (id: number) => Promise<boolean>): Promise<number> {
  let n = 0;
  for (const id of idler) {
    try {
      if (await is(id)) n += 1;
    } catch (e) {
      console.error(`Zamanlanmış iş ${id} kaydında başarısız:`, e);
    }
  }
  return n;
}

/** BR-22: süresi dolan rezervasyon yayına döner. */
export async function rezervasyonlariBirak(simdi = new Date()) {
  const ilanlar = await db.ilan.findMany({ where: { ilan_durumu: 'REZERVE', rezerve_bitis: { lte: simdi } }, select: { ilan_id: true } });
  return herBiri(ilanlar.map((i) => i.ilan_id), (id) => islemBaslat(async (tx) => {
    await kilitle(tx, 'ilan', id);
    const i = await tx.ilan.findUniqueOrThrow({ where: { ilan_id: id } });
    if (i.ilan_durumu !== 'REZERVE' || !i.rezerve_bitis || i.rezerve_bitis > simdi) return false;
    await ilaniYayinaDondur(tx, id);
    return true;
  }));
}

/** BR-09: süresinde kargolanmayan ikinci el siparişi iptal edilir. */
export async function kargolanmayanlariIptalEt(simdi = new Date()) {
  const [isGunu, tatiller] = [await parametre('SATICI_KARGO_IS_GUNU'), await resmiTatiller()];
  const adaylar = await db.siparis.findMany({
    where: { siparis_tipi: 'IKINCI_EL', siparis_durumu: 'ODENDI' },
    select: { siparis_id: true, odeme_tarihi: true },
  });
  const gecen = adaylar.filter((s) => isGunuSonu(s.odeme_tarihi!, isGunu, tatiller) < simdi);
  return herBiri(gecen.map((s) => s.siparis_id), async (id) => {
    const s = await islemBaslat(async (tx) => {
      await kilitle(tx, 'siparis', id);
      const siparis = await tx.siparis.findUniqueOrThrow({ where: { siparis_id: id }, include: { kalemler: true, odeme: true } });
      if (siparis.siparis_durumu !== 'ODENDI') return null;
      await tx.siparis.update({ where: { siparis_id: id }, data: { siparis_durumu: 'IPTAL' } });
      await tx.odeme.update({ where: { siparis_id: id }, data: { odeme_durumu: 'IADE_EDILDI' } });
      // Önce ilan yayına döner, sonra uyarı yazılır: uyarı askıya yol açarsa ilan da kaldırılır (BR-17).
      await ilaniYayinaDondur(tx, siparis.kalemler[0].ilan_id!);
      await uyariYaz(tx, siparis.satici_id!);
      return siparis;
    });
    if (!s) return false;
    await odemeServisi.iadeEt(s.odeme!.odeme_servis_ref, s.odeme!.tutar.add(s.odeme!.kargo_ucreti).toNumber());
    await bildir(s.alici_id, `Siparişiniz iptal edildi (#${id})`, 'Satıcı ürünü süresinde kargoya vermedi. Ödemeniz iade edildi.');
    await bildir(s.satici_id!, `Satışınız iptal edildi (#${id})`, 'Ürünü süresinde kargoya vermediğiniz için sipariş iptal edildi ve hesabınıza 1 uyarı yazıldı.');
    return true;
  });
}

/**
 * SRS Bölüm 7: mağaza siparişi cayma süresi iadesiz dolunca tamamlanır.
 * VARSAYIM: mağaza ödemesi de bu anda SERBEST olur (acik-sorular.md S-05).
 */
export async function magazaSiparisleriniTamamla(simdi = new Date()) {
  const gun = await parametre('CAYMA_GUN');
  const kosul = { siparis_tipi: 'MAGAZA' as const, siparis_durumu: 'TESLIM_EDILDI' as const, teslim_tarihi: { lte: ekle(simdi, -gun * GUN) }, iadeler: { none: {} } };
  const adaylar = await db.siparis.findMany({ where: kosul, select: { siparis_id: true } });
  return herBiri(adaylar.map((s) => s.siparis_id), (id) => islemBaslat(async (tx) => {
    await kilitle(tx, 'siparis', id);
    if (!(await tx.siparis.count({ where: { ...kosul, siparis_id: id } }))) return false;
    await tx.siparis.update({ where: { siparis_id: id }, data: { siparis_durumu: 'TAMAMLANDI', onay_tarihi: simdi } });
    await tx.odeme.update({ where: { siparis_id: id }, data: { odeme_durumu: 'SERBEST', serbest_tarihi: simdi } });
    return true;
  }));
}

/** Hatırlatma dışındaki tüm işler; sık aralıkla çalışır. */
export async function siraliIsler(simdi = new Date()) {
  return {
    rezervasyon: await rezervasyonlariBirak(simdi),
    iptal: await kargolanmayanlariIptalEt(simdi),
    magaza_tamamlanan: await magazaSiparisleriniTamamla(simdi),
  };
}
