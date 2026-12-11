import { app } from './app.js';
import { ortam } from './ortam.js';

app.listen(ortam.PORT, () => console.log(`API http://localhost:${ortam.PORT}`));
