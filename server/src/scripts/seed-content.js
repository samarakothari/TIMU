// Load, check or remove the example content by hand. See ../lib/exampleContent.js.
import { initDb, closeDb } from '../db/index.js';
import { seedBase } from '../db/seed.js';
import { loadExampleContent, removeExampleContent } from '../lib/exampleContent.js';

await initDb();
await seedBase();
if (process.argv.includes('--reset')) await removeExampleContent();
else await loadExampleContent({ dryRun: process.argv.includes('--dry-run') });
await closeDb();
process.exit(0);
