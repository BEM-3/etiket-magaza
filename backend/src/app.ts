import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { GENEL_KLASOR, ortam } from './ortam.js';
import { hataYakala } from './middleware/dogrula.js';
import { adminYollari } from './modules/admin.js';
import { dashboardYollari } from './modules/dashboard.js';
import { depoYollari } from './modules/depo.js';
import { gardiropYollari, ilanYollari } from './modules/ilan.js';
import { entegrasyonYollari, kargoSimulasyonYollari } from './modules/kargo.js';
import { katalogYollari } from './modules/katalog.js';
import { kimlikYollari } from './modules/kimlik.js';
import { odemeYollari } from './modules/odeme.js';
import { saticiYollari } from './modules/satici.js';
import { siparisYollari } from './modules/siparis.js';
import { vitrinYollari } from './modules/vitrin.js';

export const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: ortam.WEB_ADRESI, exposedHeaders: ['Content-Disposition'] }));
app.use(express.json({ limit: '200kb' }));
app.use('/uploads', express.static(GENEL_KLASOR, { index: false, maxAge: '1d' }));

app.get('/api/saglik', (_req, res) => void res.json({ durum: 'çalışıyor' }));
app.use('/api/kimlik', kimlikYollari);
app.use('/api/vitrin', vitrinYollari);
app.use('/api/katalog', katalogYollari);
app.use('/api/depo', depoYollari);
app.use('/api/kargo-simulasyonu', kargoSimulasyonYollari);
app.use('/api/integrations', entegrasyonYollari);
app.use('/api/odeme', odemeYollari);
app.use('/api/siparisler', siparisYollari);
app.use('/api/gardirop', gardiropYollari);
app.use('/api/ilanlar', ilanYollari);
app.use('/api/satici', saticiYollari);
app.use('/api/admin', adminYollari);
app.use('/api/dashboard', dashboardYollari);

app.use((_req, res) => void res.status(404).json({ mesaj: 'Aradığınız adres bulunamadı.' }));
app.use(hataYakala);
