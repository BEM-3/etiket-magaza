// Demo: zamanlanmış işleri beklemeden bir kez çalıştırır. Kullanım: npm run isler -w backend
import { db } from '../src/db.js';
import { hatirlatmaGonder, siraliIsler } from '../src/jobs/isler.js';

console.log(await siraliIsler(), { hatirlatma: await hatirlatmaGonder() });
await db.$disconnect();
