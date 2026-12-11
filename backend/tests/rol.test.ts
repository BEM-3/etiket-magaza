// PROJ-08 — FR-05: rol kontrolü
import express from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import { hataYakala } from '../src/middleware/dogrula.js';
import { requireRole } from '../src/middleware/kimlik.js';
import { oyuncu, request, temizle } from './yardimci.js';

const deneme = express();
deneme.get('/yalniz-admin', requireRole('ADMIN'), (_req, res) => void res.json({ tamam: true }));
deneme.use(hataYakala);

const istek = async (rol?: 'UYE' | 'ADMIN') => {
  const r = request(deneme).get('/yalniz-admin');
  return rol ? r.set('Authorization', `Bearer ${(await oyuncu(rol)).t}`) : r;
};

beforeEach(temizle);

describe('rol kontrolü (FR-05)', () => {
  it('girişsiz istek 401 alır', async () => {
    expect((await istek()).status).toBe(401);
  });

  it('yetkisiz rol 403 ve Türkçe mesaj alır', async () => {
    const r = await istek('UYE');
    expect(r.status).toBe(403);
    expect(r.body.mesaj).toBe('Bu işlem için yetkiniz yok.');
  });

  it('izinli rol geçer', async () => {
    expect((await istek('ADMIN')).status).toBe(200);
  });
});
