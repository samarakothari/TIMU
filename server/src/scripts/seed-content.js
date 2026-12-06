// Fills TIMU with clearly-labelled DEMO content: anonymous posts for every
// category and the official communities, fictional reaction counts and
// community member counts.
//
//   npm run seed:content              add demo content (safe to run again: no duplicates)
//   npm run seed:content -- --dry-run check every post against moderation, write nothing
//   npm run seed:content -- --reset   remove this demo content again
//
// Genuine data is never changed: posts are owned by is_demo accounts and flagged
// is_demo (kept in the database only, so it can be removed with --reset), fictional reactions live in
// posts.demo_reaction_counts and fictional members in communities.demo_members.
// Real reactions and memberships are still counted from their own tables.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { initDb, closeDb, query, one, many } from '../db/index.js';
import { seedBase } from '../db/seed.js';
import { hashPassword } from '../lib/auth.js';
import { analyzeText } from '../lib/moderation.js';
import { anonIdentity } from '../lib/anon.js';
import { recountReactions } from '../lib/postsvc.js';
import { recountComments } from '../lib/safety.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, 'demo-content');
const dryRun = process.argv.includes('--dry-run');
const reset = process.argv.includes('--reset');

// Deterministic randomness so every run (and every server) gets the same numbers.
let seed = 20261205;
const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

const PURPOSES = ['venting', 'advice', 'am_i_wrong', 'sharing', 'laugh', 'discussion'];
const TYPE_FOR = { advice: 'advice', laugh: 'meme', sharing: 'experience', am_i_wrong: 'text', venting: 'text', discussion: 'text' };
// Which reactions people tend to leave on each kind of post.
const MIX = {
  laugh: { funny: 6, cringe: 4, fire: 1, shook: 0.8, cry: 1.2 },
  venting: { cry: 6, fire: 1.5, cringe: 0.6, shook: 0.4, funny: 0 },
  advice: { fire: 4, shook: 2.5, cringe: 1.5, cry: 1, funny: 0.4 },
  am_i_wrong: { shook: 4, cringe: 3.5, fire: 1.5, funny: 1.5, cry: 0.6 },
  sharing: { fire: 4, cringe: 2, funny: 2, cry: 1.5, shook: 1.5 },
  discussion: { fire: 5, shook: 4, funny: 2, cringe: 1, cry: 0.3 },
  timu: { funny: 6, cringe: 5, cry: 2.2, shook: 1.4, fire: 1.2 },
};

/**
 * Parse a content file. Each post starts with a header line
 *   ## Title || purpose || tag1, tag2            (category files)
 *   ## community || category || Title || purpose || tags   (communities file)
 * followed by the body on the next line(s).
 */
function parse(text, withPlacement) {
  const posts = [];
  let cur = null;
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (line.startsWith('## ')) {
      if (cur) posts.push(cur);
      const parts = line.slice(3).split('||').map((s) => s.trim());
      if (withPlacement) {
        const [community, category, title, purpose, tags] = parts;
        cur = { community, category, title, purpose, tags, body: [] };
      } else {
        const [title, purpose, tags] = parts;
        cur = { title, purpose, tags, body: [] };
      }
      cur.answers = [];
    } else if (cur && line.startsWith('> ')) cur.answers.push(line.slice(2).trim());
    else if (cur && (line || cur.body.length)) cur.body.push(line);
  }
  if (cur) posts.push(cur);
  return posts.map((p) => ({
    ...p,
    title: (p.title || '').slice(0, 140),
    body: p.body.join('\n').trim().slice(0, 5000),
    tags: (p.tags || '').split(',').map((t) => t.trim().toLowerCase().replace(/[^a-z0-9-]/g, '')).filter(Boolean).slice(0, 6),
  }));
}

function demoReactions(purpose, i) {
  // Heavy-tailed: most posts get a modest number, a few take off.
  const r = rand();
  let total = r < 0.55 ? 4 + Math.floor(rand() * 40)
    : r < 0.85 ? 40 + Math.floor(rand() * 140)
      : r < 0.97 ? 180 + Math.floor(rand() * 420)
        : 600 + Math.floor(rand() * 1400);
  if (i % 17 === 3) total += 250; // a few extra standouts per category
  const mix = MIX[purpose] || MIX.sharing;
  const weights = Object.entries(mix).map(([k, w]) => [k, w * (0.6 + rand() * 0.8)]);
  const sum = weights.reduce((s, [, w]) => s + w, 0);
  const counts = {};
  for (const [k, w] of weights) {
    const n = Math.round((total * w) / sum);
    if (n > 0) counts[k] = n;
  }
  return counts;
}

const DEMO_MEMBERS = {
  'study-groups': 2140, books: 1385, music: 2960, gaming: 3310, 'fashion-creativity': 1720,
  entrepreneurship: 905, 'movies-series': 2475, sports: 1490,
};

await initDb();
await seedBase();

if (reset) {
  await query(`DELETE FROM comments WHERE demo_key IS NOT NULL`);
  const r = await query(`DELETE FROM posts WHERE legacy_id LIKE 'demo:%'`);
  const u = await query(`DELETE FROM users WHERE is_demo AND username LIKE 'demo\\_x\\_%'`);
  await query(`UPDATE posts SET demo_reaction_counts='{}'::jsonb WHERE demo_reaction_counts <> '{}'::jsonb`);
  for (const p of await many(`SELECT id FROM posts WHERE is_demo`)) await recountReactions('posts', 'post_id', 'post_reactions', p.id);
  await query(`UPDATE communities SET demo_members=0`);
  await query(`UPDATE communities SET member_count=(SELECT count(*) FROM community_members m WHERE m.community_id=communities.id AND m.status='active'),
    post_count=(SELECT count(*) FROM posts p WHERE p.community_id=communities.id AND p.status='published')`);
  console.log(`Removed ${r.rowCount} demo posts and ${u.rowCount} demo authors; cleared demo reactions and member counts.`);
  await closeDb();
  process.exit(0);
}

// ---- Load content ----
const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.txt')).sort();
const all = [];
for (const f of files) {
  const text = await fs.readFile(path.join(dir, f), 'utf8');
  const isComm = f === 'communities.txt';
  const base = f.replace(/\.txt$/, '');
  const slug = base.replace(/\.\d+$/, ''); // today-i-messed-up.2.txt -> today-i-messed-up
  parse(text, isComm).forEach((p, i) => all.push({ ...p, category: isComm ? p.category : slug, key: `demo:${base}:${i + 1}`, n: i }));
}

const cats = new Set((await many(`SELECT slug FROM categories`)).map((c) => c.slug));
const comms = new Map((await many(`SELECT id, slug FROM communities`)).map((c) => [c.slug, c.id]));
const problems = [];
const seenBodies = new Set();
for (const p of all) {
  if (!cats.has(p.category)) problems.push(`${p.key}: unknown category "${p.category}"`);
  if (p.community && !comms.has(p.community)) problems.push(`${p.key}: unknown community "${p.community}"`);
  if (!PURPOSES.includes(p.purpose)) problems.push(`${p.key}: bad purpose "${p.purpose}"`);
  if (!p.title && !p.body) problems.push(`${p.key}: empty`);
  const norm = p.body.toLowerCase().replace(/\W+/g, ' ');
  if (seenBodies.has(norm)) problems.push(`${p.key}: duplicate body`);
  seenBodies.add(norm);
  const mod = analyzeText(`${p.title}\n${p.body}\n${p.tags.join(' ')}`, { kind: 'post' });
  if (mod.action === 'block' || mod.action === 'hold' || mod.crisis) problems.push(`${p.key}: moderation ${mod.action} (${mod.reasons.join(', ')}) — "${p.title}"`);
  p.contentWarning = !!mod.contentWarning;
  (p.answers || []).forEach((a, j) => {
    const am = analyzeText(a, { kind: 'comment' });
    if (am.action === 'block' || am.action === 'hold' || am.crisis) problems.push(`${p.key}: answer ${j + 1} moderation ${am.action} (${am.reasons.join(', ')})`);
  });
}
const byCat = {};
for (const p of all) byCat[p.category] = (byCat[p.category] || 0) + 1;
console.log(`Loaded ${all.length} demo posts:`, byCat, `and ${all.reduce((n, p) => n + (p.answers?.length || 0), 0)} Advice Corner answers`);
if (problems.length) {
  console.log(`Skipping ${problems.length} post(s) with problems:\n  ${problems.join('\n  ')}`);
}
const bad = new Set(problems.map((x) => x.split(':').slice(0, 3).join(':')));
if (dryRun) { await closeDb(); process.exit(0); }

// ---- Demo authors (never shown: every demo post is anonymous) ----
const AUTHOR_COUNT = 30;
const authors = [];
const pw = await hashPassword(crypto.randomBytes(32).toString('hex'));
for (let i = 1; i <= AUTHOR_COUNT; i += 1) {
  const username = `demo_x_${String(i).padStart(2, '0')}`;
  let u = await one(`SELECT id FROM users WHERE username=$1`, [username]);
  if (!u) {
    u = await one(
      `INSERT INTO users(email, password_hash, username, display_name, bio, avatar_emoji, avatar_color, birth_date, onboarded, discoverable, is_demo, is_private)
       VALUES ($1,$2,$3,'Member','', '✨', '#d946ef', '2006-06-01', true, false, true, true) RETURNING id`,
      [`${username}@demo.timu.invalid`, pw, username],
    );
  }
  authors.push(u.id);
}

// ---- Posts ----
let added = 0;
let skipped = 0;
const now = Date.now();
for (const p of all) {
  if (bad.has(p.key)) continue;
  if (await one(`SELECT 1 FROM posts WHERE legacy_id=$1`, [p.key])) { skipped += 1; continue; }
  const id = crypto.randomUUID();
  const author = authors[Math.floor(rand() * authors.length)];
  // Spread over the last ~6 weeks, more of them recent.
  const ageHours = Math.pow(rand(), 1.8) * 24 * 42 + rand() * 3;
  const created = new Date(now - ageHours * 3600e3);
  await query(
    `INSERT INTO posts(id, author_id, is_anon, anon_name, category_slug, community_id, type, purpose, title, body, tags, status,
       content_warning, is_demo, legacy_id, demo_reaction_counts, created_at, updated_at)
     VALUES ($1,$2,true,$3,$4,$5,$6,$7,$8,$9,$10,'published',$11,true,$12,$13,$14,$14)`,
    [id, author, anonIdentity(author, id).name, p.category, p.community ? comms.get(p.community) : null, TYPE_FOR[p.purpose] || 'text',
      p.purpose, p.title, p.body, p.tags, p.contentWarning, p.key, JSON.stringify(demoReactions(p.category === 'today-i-messed-up' ? 'timu' : p.purpose, p.n)), created],
  );
  await recountReactions('posts', 'post_id', 'post_reactions', id);
  added += 1;
}

// ---- Fictional reactions on the older demo posts too (never on genuine posts) ----
const older = await many(`SELECT id, purpose FROM posts WHERE is_demo AND demo_reaction_counts = '{}'::jsonb AND status='published'`);
older.forEach((p) => { p.counts = demoReactions(p.purpose, 3); });
for (const p of older) {
  await query(`UPDATE posts SET demo_reaction_counts=$2 WHERE id=$1`, [p.id, JSON.stringify(p.counts)]);
  await recountReactions('posts', 'post_id', 'post_reactions', p.id);
}

// ---- Advice Corner: keep demo question topics in step, add demo answers ----
// Answers are anonymous comments by the demo accounts, flagged with a demo_key
// so they can be found (and removed) again; fictional "helpful" counts live in
// comments.demo_reaction_counts and genuine reactions are still counted on top.
let answers = 0;
for (const p of all) {
  if (!p.answers?.length || bad.has(p.key)) continue;
  const post = await one(`SELECT id, author_id, created_at FROM posts WHERE legacy_id=$1 AND is_demo`, [p.key]);
  if (!post) continue;
  await query(`UPDATE posts SET tags=$2 WHERE id=$1`, [post.id, p.tags]);
  for (let j = 0; j < p.answers.length; j += 1) {
    const key = `${p.key}:a${j + 1}`;
    if (await one(`SELECT 1 FROM comments WHERE demo_key=$1`, [key])) continue;
    let author = authors[(p.n * 7 + j * 3 + 5) % authors.length];
    if (author === post.author_id) author = authors[(p.n * 7 + j * 3 + 6) % authors.length]; // never answer your own question
    const id = crypto.randomUUID();
    const created = new Date(new Date(post.created_at).getTime() + (1 + j * 3 + rand() * 20) * 3600e3);
    const top = Math.round((j === 0 ? 40 : j === 1 ? 18 : 8) + rand() * (j === 0 ? 220 : 90));
    const counts = { helpful: top, relatable: Math.round(top * (0.2 + rand() * 0.4)), support: Math.round(top * (0.1 + rand() * 0.3)) };
    await query(
      `INSERT INTO comments(id, post_id, depth, author_id, is_anon, anon_name, body, status, demo_key, demo_reaction_counts, created_at)
       VALUES ($1,$2,0,$3,true,$4,$5,'published',$6,$7,$8)`,
      [id, post.id, author, anonIdentity(author, post.id).name, p.answers[j], key, JSON.stringify(counts), created > new Date() ? new Date() : created],
    );
    await recountReactions('comments', 'comment_id', 'comment_reactions', id);
    answers += 1;
  }
  await recountComments(post.id);
}

// ---- Retire older example posts that the current files no longer contain ----
// Only seeded example content is touched (legacy_id 'demo:…', or the early
// sample posts in the refreshed categories); genuine posts are never deleted.
const REFRESHED = [...new Set(files.filter((f) => /\.\d+\.txt$/.test(f)).map((f) => f.replace(/\.\d+\.txt$/, '')))]
  .filter((s) => s !== 'today-i-messed-up' && s !== 'advice-corner');
const keep = all.filter((p) => !bad.has(p.key)).map((p) => p.key);
const gone = await query(`DELETE FROM posts WHERE legacy_id LIKE 'demo:%' AND NOT (legacy_id = ANY($1))`, [keep]);
const goneNamed = await query(
  `DELETE FROM posts WHERE is_demo AND legacy_id IS NULL AND community_id IS NULL AND category_slug = ANY($1)`, [REFRESHED],
);

// ---- Communities ----
for (const [slug, id] of comms) {
  const n = DEMO_MEMBERS[slug] ?? 0;
  await query(`UPDATE communities SET demo_members=$2 WHERE id=$1`, [id, n]);
}
await query(`UPDATE communities SET member_count=demo_members + (SELECT count(*) FROM community_members m WHERE m.community_id=communities.id AND m.status='active'),
  post_count=(SELECT count(*) FROM posts p WHERE p.community_id=communities.id AND p.status='published')`);

console.log(`Added ${added} demo posts (${skipped} already there), retired ${gone.rowCount + goneNamed.rowCount} older example posts, demo reactions on ${older.length} older demo posts, demo member counts on official communities, ${answers} new Advice Corner answers.`);
await closeDb();
