// Demo: zamanlanmış işleri beklemeden bir kez çalıştırır. Kullanım: npm run isler -w backend
import { db } from '../src/db.js';
import { siraliIsler } from '../src/jobs/isler.js';

console.log(await siraliIsler());
await db.$disconnect();
