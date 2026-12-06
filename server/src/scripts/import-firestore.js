// Imports stories from TIMU 1.0 (Firestore "posts" collection) into TIMU 2.0.
//
//   npm run import:firestore -- --file ./posts.json
//       A JSON array of { id, title, story, createdAt } (e.g. exported from the
//       Firebase console or `firebase firestore:export` converted to JSON).
//   npm run import:firestore -- --project <firebase-project-id>
//       Reads the collection through the Firestore REST API. Set FIRESTORE_TOKEN
//       to an OAuth access token if your security rules don't allow public reads.
//   Add --dry-run to see what would happen without writing anything.
//
// Legacy accounts can't be migrated (passwords lived in Firebase Auth), so stories
// are imported as anonymous posts owned by a "TIMU Archive" account, in Today I Messed Up
// with the #today-i-messed-up tag. Emails and usernames from 1.0 are never copied.
// Every story is screened by the same moderation rules as new posts: anything that
// would be blocked or held is imported as "pending" for a moderator to review.
// Re-running is safe: stories already imported (by legacy id) are skipped.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { initDb, closeDb, one, query } from '../db/index.js';
import { seedBase } from '../db/seed.js';
import { hashPassword } from '../lib/auth.js';
import { anonIdentity } from '../lib/anon.js';
import { analyzeText } from '../lib/moderation.js';
import { systemReport } from '../lib/safety.js';

const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const dryRun = args.includes('--dry-run');
const file = arg('--file');
const project = arg('--project');
if (!file && !project) {
  console.error('Usage: npm run import:firestore -- (--file posts.json | --project <id>) [--dry-run]');
  process.exit(1);
}

const fromFirestoreValue = (v) => {
  if (!v || typeof v !== 'object') return v;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, fromFirestoreValue(x)]));
  return null;
};

async function loadFromProject(id) {
  const out = [];
  let pageToken = '';
  do {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(id)}/databases/(default)/documents/posts?pageSize=300${pageToken ? `&pageToken=${pageToken}` : ''}`;
    const res = await fetch(url, { headers: process.env.FIRESTORE_TOKEN ? { authorization: `Bearer ${process.env.FIRESTORE_TOKEN}` } : {} });
    if (!res.ok) throw new Error(`Firestore returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = await res.json();
    for (const doc of data.documents || []) {
      const f = Object.fromEntries(Object.entries(doc.fields || {}).map(([k, v]) => [k, fromFirestoreValue(v)]));
      out.push({ id: doc.name.split('/').pop(), title: f.title, story: f.story, createdAt: f.createdAt || doc.createTime });
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return out;
}

const docs = file ? JSON.parse(await fs.readFile(file, 'utf8')) : await loadFromProject(project);
if (!Array.isArray(docs)) throw new Error('Expected an array of posts.');

await initDb();
await seedBase();

let archive = await one(`SELECT * FROM users WHERE username='timu_archive'`);
if (!archive && !dryRun) {
  archive = await one(
    `INSERT INTO users(email, password_hash, username, display_name, bio, avatar_emoji, avatar_color, birth_date, onboarded, discoverable)
     VALUES ('archive@timu.invalid', $1, 'timu_archive', 'TIMU Archive', 'Stories shared on the original TIMU, kept anonymous.', '📜', '#a855f7', '2004-01-01', true, false) RETURNING *`,
    [await hashPassword(crypto.randomBytes(32).toString('hex'))],
  );
}

const stats = { imported: 0, pending: 0, skipped: 0, empty: 0 };
for (const d of docs) {
  const legacyId = `fs:${String(d.id || '').slice(0, 100)}`;
  const title = String(d.title || '').trim().slice(0, 140);
  const body = String(d.story || d.body || '').trim().slice(0, 5000);
  if (!d.id || (!title && !body)) { stats.empty += 1; continue; }
  if (await one(`SELECT 1 FROM posts WHERE legacy_id=$1`, [legacyId])) { stats.skipped += 1; continue; }
  const mod = analyzeText(`${title}\n${body}`, { kind: 'post' });
  const status = mod.action === 'block' || mod.action === 'hold' ? 'pending' : 'published';
  stats[status === 'pending' ? 'pending' : 'imported'] += 1;
  if (dryRun) continue;
  const id = crypto.randomUUID();
  const created = d.createdAt && !Number.isNaN(new Date(d.createdAt).getTime()) ? new Date(d.createdAt) : new Date();
  await query(
    `INSERT INTO posts(id, author_id, is_anon, anon_name, category_slug, type, purpose, title, body, tags, status, content_warning, legacy_id, created_at)
     VALUES ($1,$2,true,$3,'today-i-messed-up','experience','laugh',$4,$5,$6,$7,$8,$9,$10)`,
    [id, archive.id, anonIdentity(archive.id, id).name, title, body, ['today-i-messed-up'], status, !!mod.contentWarning, legacyId, created],
  );
  if (status === 'pending' || mod.action === 'flag') {
    await systemReport({ targetType: 'post', targetId: id, ownerId: archive.id, reasons: mod.reasons, priority: mod.priority || 2, excerpt: `${title}\n${body}`.slice(0, 300) });
  }
}

console.log(`${dryRun ? '[dry run] ' : ''}Imported ${stats.imported}, held for review ${stats.pending}, already imported ${stats.skipped}, empty ${stats.empty}.`);
await closeDb();
