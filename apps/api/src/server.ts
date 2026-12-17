import { app } from './app';
import { env } from './env';
import { scheduleMaintenance } from './services/maintenance';

app.listen(env.PORT, () => console.log(`API listening on :${env.PORT}`));
scheduleMaintenance();
