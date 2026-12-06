// Moves stories imported from the original TIMU app (legacy_id 'fs:…') out of
// older categories and into the "Today I Messed Up" category when they read like a
// mess-up story. Only the category changes; text, reactions and dates stay.
//
//   node src/scripts/move-archive-timus.js --dry-run   # list what would move
//   node src/scripts/move-archive-timus.js             # move them
//   node src/scripts/move-archive-timus.js --all       # move every archive story
import { initDb, many, query, closeDb } from '../db/index.js';
import { seedBase } from '../db/seed.js';
import { TIMU_CATEGORY } from '../lib/content.js';

const dryRun = process.argv.includes('--dry-run');
const everything = process.argv.includes('--all');
const MESS = /mess(ed)?[\s-]*up|messing up|\btimu\b|oops|whoops|embarrass|accident|by mistake|mistake|forgot|fail(ed)?\b|tripp?ed|fell\b|spill|awkward|cringe|wrong (person|chat|class|bus|room)|locked (myself|out)|walked into|instead of|blunder|epic fail|facepalm|why did i|i swear|never again/i;

await initDb();
await seedBase();
const rows = await many(`SELECT id, title, body FROM posts WHERE legacy_id LIKE 'fs:%' AND category_slug IS DISTINCT FROM $1`, [TIMU_CATEGORY]);
const moving = rows.filter((p) => everything || MESS.test(`${p.title}\n${p.body}`));
for (const p of moving) console.log(`${dryRun ? 'would move' : 'moving'}: ${(p.title || p.body).replace(/\s+/g, ' ').slice(0, 80)}`);
if (!dryRun && moving.length) {
  await query(`UPDATE posts SET category_slug=$1 WHERE id = ANY($2::uuid[])`, [TIMU_CATEGORY, moving.map((p) => p.id)]);
}
console.log(`${dryRun ? '[dry run] ' : ''}${moving.length} of ${rows.length} archive stories ${dryRun ? 'would move' : 'moved'} to Today I Messed Up; ${rows.length - moving.length} stay where they are.`);
await closeDb();
