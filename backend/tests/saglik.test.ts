import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app.js';

describe('API iskeleti', () => {
  it('sağlık ucu çalışır', async () => {
    const y = await request(app).get('/api/saglik');
    expect(y.status).toBe(200);
    expect(y.body).toEqual({ durum: 'çalışıyor' });
  });

  it('bilinmeyen adres Türkçe 404 döner (NFR-17)', async () => {
    const y = await request(app).get('/api/yok');
    expect(y.status).toBe(404);
    expect(y.body.mesaj).toBe('Aradığınız adres bulunamadı.');
  });
});
