// PROJ-12 — FR-13, FR-15, BR-01, BR-27
import { Router } from 'express';
import { z } from 'zod';
import { db, type Islem } from '../db.js';
import { dogrula, idOku } from '../middleware/dogrula.js';
import { requireRole } from '../middleware/kimlik.js';
import { etiketKoduUret } from '../services/guvenlik.js';
import { bulunamadi } from '../services/hata.js';
import { satilabilirStok } from '../services/islemler.js';

export const depoYollari = Router();
depoYollari.use(requireRole('DEPO'));

// --- Stok girişi (FR-13) ---

depoYollari.get('/varyantlar', async (_req, res) => {
  const varyantlar = await db.urunVaryant.findMany({
    include: { urun: { select: { ad: true, urun_durumu: true } } },
    orderBy: [{ urun: { ad: 'asc' } }, { renk: 'asc' }, { beden: 'asc' }],
  });
  const stok = await satilabilirStok(varyantlar.map((v) => v.varyant_id));
  res.json(varyantlar.map((v) => ({
    varyant_id: v.varyant_id,
    urun: v.urun.ad,
    urun_durumu: v.urun.urun_durumu,
    beden: v.beden,
    renk: v.renk,
    stok: stok.get(v.varyant_id) ?? 0,
  })));
});

/** Adet kadar parça ve benzersiz kod üretir; çok düşük olasılıklı çakışmada yeni kod dener (BR-01). */
export async function parcaUret(varyantId: number, adet: number, istemci: Islem = db): Promise<string[]> {
  const kodlar: string[] = [];
  while (kodlar.length < adet) {
    const adaylar = Array.from({ length: adet - kodlar.length }, etiketKoduUret);
    const eklenen = await istemci.urunBirimi.createManyAndReturn({
      data: adaylar.map((etiket_kodu) => ({ varyant_id: varyantId, etiket_kodu })),
      skipDuplicates: true,
      select: { etiket_kodu: true },
    });
    kodlar.push(...eklenen.map((e) => e.etiket_kodu));
  }
  return kodlar;
}

depoYollari.post('/stok', async (req, res) => {
  const v = dogrula(
    z.object({
      varyant_id: z.number('Ürün, beden ve renk seçin.').int().positive(),
      adet: z.number('Adet girin.').int('Adet tam sayı olmalıdır.').min(1, 'Adet en az 1 olmalıdır.').max(500, 'Tek seferde en fazla 500 parça eklenebilir.'),
    }),
    req.body,
  );
  const varyant = await db.urunVaryant.findUnique({ where: { varyant_id: v.varyant_id }, include: { urun: true } });
  if (!varyant) throw bulunamadi('Varyant bulunamadı.');
  const kodlar = await db.$transaction((tx) => parcaUret(v.varyant_id, v.adet, tx));
  res.status(201).json({ urun: varyant.urun.ad, beden: varyant.beden, renk: varyant.renk, kodlar });
});

/** Etiketleri yeniden listelemek için depodaki parçaların kodları. */
depoYollari.get('/varyantlar/:id/parcalar', async (req, res) => {
  const parcalar = await db.urunBirimi.findMany({
    where: { varyant_id: idOku(req), birim_durumu: 'DEPODA' },
    select: { birim_id: true, etiket_kodu: true, olusturma_tarihi: true },
    orderBy: { birim_id: 'asc' },
  });
  res.json(parcalar);
});
