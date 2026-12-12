// Zamanlanmış işler. Her iş, kayıtları tek tek kilitleyip koşulu yeniden kontrol eder;
// aynı anda iki kez çalışması veya bir kayıtta hata alması diğerlerini etkilemez.
import { db } from '../db.js';
import { islemBaslat, kilitle } from '../services/islemler.js';
import { parametre } from '../services/parametre.js';
import { ekle, GUN } from '../services/zaman.js';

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
    magaza_tamamlanan: await magazaSiparisleriniTamamla(simdi),
  };
}
