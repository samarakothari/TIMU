import { initDb, closeDb } from '../db/index.js';
import { seedBase } from '../db/seed.js';
await initDb();
await seedBase();
console.log('Database migrated and base data seeded.');
await closeDb();
