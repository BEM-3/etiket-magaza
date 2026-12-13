import cron from 'node-cron';
import { app } from './app.js';
import { siraliIsler } from './jobs/isler.js';
import { ortam } from './ortam.js';

app.listen(ortam.PORT, () => console.log(`API http://localhost:${ortam.PORT}`));

cron.schedule('* * * * *', async () => {
  try {
    const s = await siraliIsler();
    if (Object.values(s).some(Boolean)) console.log('Zamanlanmış işler:', s);
  } catch (e) {
    console.error('Zamanlanmış işler çalışmadı:', e);
  }
}, { noOverlap: true });
