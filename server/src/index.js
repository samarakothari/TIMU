import http from 'node:http';
import { config } from './config.js';
import { initDb, dbKind } from './db/index.js';
import { seedBase } from './db/seed.js';
import { createApp } from './app.js';
import { initRealtime } from './lib/realtime.js';
import { startJobs } from './jobs.js';

await initDb();
await seedBase();
const app = createApp();
const server = http.createServer(app);
initRealtime(server);
startJobs();
server.listen(config.port, () => {
  console.log(`TIMU API listening on :${config.port} (db: ${dbKind()}, clients: ${config.clientOrigins.join(', ')})`);
});

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
