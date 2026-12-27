// Example content for TIMU: anonymous posts for every category, fictional
// reaction counts, and answers for the example questions.
//
// The server loads it by itself once per version of the content (see
// loadExampleContentOnce). It can also be run by hand:
//
//   npm run seed:content              add it now (safe to run again: no duplicates)
//   npm run seed:content -- --dry-run check every post against moderation, write nothing
//   npm run seed:content -- --reset   remove it again
//
// Genuine data is never changed: posts are owned by is_demo accounts and flagged
// is_demo (kept in the database only, so it can be removed with --reset), fictional reactions live in
// posts.demo_reaction_counts. Real reactions are still counted from their own table.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { query, one, many, tx } from '../db/index.js';
import { hashPassword } from './auth.js';
import { analyzeText } from './moderation.js';
import { anonIdentity } from './anon.js';
import { recountReactions } from './postsvc.js';
import { recountComments } from './safety.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, '..', 'scripts', 'demo-content');

// Deterministic randomness so every run (and every server) gets the same numbers.
const SEED = 20261205;
let seed = SEED;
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
 * followed by the body on the next line(s).
 */
function parse(text) {
  const posts = [];
  let cur = null;
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (line.startsWith('## ')) {
      if (cur) posts.push(cur);
      const parts = line.slice(3).split('||').map((s) => s.trim());
      const [title, purpose, tags] = parts;
      cur = { title, purpose, tags, body: [] };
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

/** Remove all of it again. */
export async function removeExampleContent() {
  await query(`DELETE FROM comments WHERE demo_key IS NOT NULL`);
  const r = await query(`DELETE FROM posts WHERE legacy_id LIKE 'demo:%'`);
  const u = await query(`DELETE FROM users WHERE is_demo AND username LIKE 'demo\\_x\\_%'`);
  await query(`UPDATE posts SET demo_reaction_counts='{}'::jsonb WHERE demo_reaction_counts <> '{}'::jsonb`);
  for (const p of await many(`SELECT id FROM posts WHERE is_demo`)) await recountReactions('posts', 'post_id', 'post_reactions', p.id);
  console.log(`Removed ${r.rowCount} demo posts and ${u.rowCount} demo authors; cleared demo reactions.`);
}

/** Add whatever is missing and bring example advice up to date. */
export async function loadExampleContent({ dryRun = false } = {}) {
  seed = SEED;
  // ---- Load content ----
  const panels = JSON.parse(await fs.readFile(path.join(dir, 'advice-panels.json'), 'utf8'));
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.txt')).sort();
  const NEWEST = 'today-i-messed-up.7.txt'; // the latest batch goes to the top of "New"
  const all = [];
  for (const f of files) {
    const text = await fs.readFile(path.join(dir, f), 'utf8');
    const base = f.replace(/\.txt$/, '');
    const slug = base.replace(/\.\d+$/, ''); // today-i-messed-up.2.txt -> today-i-messed-up
    parse(text).forEach((p, i) => {
      // Advice Corner only shows the example questions that have a written panel.
      if (slug === 'advice-corner' && !panels[`${base}:${i + 1}`]) return;
      all.push({ ...p, category: slug, key: `demo:${base}:${i + 1}`, n: i, fresh: f === NEWEST });
    });
  }

  const cats = new Set((await many(`SELECT slug FROM categories`)).map((c) => c.slug));
  const problems = [];
  const seenBodies = new Set();
  for (const p of all) {
    if (!cats.has(p.category)) problems.push(`${p.key}: unknown category "${p.category}"`);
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
  for (const [key, list] of Object.entries(panels)) {
    for (const a of list) {
      const m = analyzeText(Object.values(a).join('\n'), { kind: 'comment' });
      if (m.crisis || ['hold', 'block'].includes(m.action)) problems.push(`panel:${key}:${a.title}: moderation ${m.reasons.join(', ')}`);
    }
  }
  const byCat = {};
  for (const p of all) byCat[p.category] = (byCat[p.category] || 0) + 1;
  console.log(`Loaded ${all.length} demo posts:`, byCat, `and ${all.reduce((n, p) => n + (p.answers?.length || 0), 0)} Advice Corner answers`);
  if (problems.length) {
    console.log(`Skipping ${problems.length} post(s) with problems:\n  ${problems.join('\n  ')}`);
  }
  const bad = new Set(problems.map((x) => x.split(':').slice(0, 3).join(':')));
  if (dryRun) return;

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
    const ageHours = p.fresh ? rand() * 4 : Math.pow(rand(), 1.8) * 24 * 42 + rand() * 3;
    const created = new Date(now - ageHours * 3600e3);
    await query(
      `INSERT INTO posts(id, author_id, is_anon, anon_name, category_slug, type, purpose, title, body, tags, status,
         content_warning, is_demo, legacy_id, demo_reaction_counts, created_at, updated_at)
       VALUES ($1,$2,true,$3,$4,$5,$6,$7,$8,$9,'published',$10,true,$11,$12,$13,$13)`,
      [id, author, anonIdentity(author, id).name, p.category, TYPE_FOR[p.purpose] || 'text',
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
  // sample posts in the refreshed categories); genuine posts are never touched.
  // They are hidden, not erased, so anything real people wrote under them is kept.
  const REFRESHED = [...new Set(files.filter((f) => /\.\d+\.txt$/.test(f)).map((f) => f.replace(/\.\d+\.txt$/, '')))]
    .filter((s) => s !== 'today-i-messed-up');
  const keep = all.filter((p) => !bad.has(p.key)).map((p) => p.key);
  const gone = await query(`UPDATE posts SET status='deleted' WHERE legacy_id LIKE 'demo:%' AND NOT (legacy_id = ANY($1)) AND status <> 'deleted'`, [keep]);
  const goneNamed = await query(
    `UPDATE posts SET status='deleted' WHERE is_demo AND legacy_id IS NULL AND category_slug = ANY($1) AND status <> 'deleted'`, [REFRESHED],
  );

  // ---- Ready-made advice panels for some example questions ----
  // Written in advance and labelled that way in the app. Questions from real
  // people always get answers generated for them, never these.
  let panelCount = 0;
  for (const [key, list] of Object.entries(panels)) {
    const post = await one(`SELECT id FROM posts WHERE legacy_id=$1 AND is_demo`, [`demo:${key}`]);
    if (!post) continue;
    // All five answers or none, so an interrupted load can't leave half a panel.
    const fresh = await tx(async (q) => {
      const made = await q.query(`INSERT INTO advice_runs(post_id, status, source) VALUES ($1,'ready','editorial') ON CONFLICT DO NOTHING`, [post.id]);
      if (!made.rowCount) return false;
      for (const [i, a] of list.entries()) {
        await q.query(`INSERT INTO advice_answers(post_id, position, persona, emoji, title, opener, advice, closer) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [post.id, i, a.persona, a.emoji, a.title, a.opener, a.advice, a.closer]);
      }
      return true;
    });
    if (fresh) { panelCount += 1; continue; }
    // Already there: bring the wording up to date and keep people's reactions.
    if (!await one(`SELECT 1 FROM advice_runs WHERE post_id=$1 AND source='editorial'`, [post.id])) continue;
    for (const [i, a] of list.entries()) {
      await query(`UPDATE advice_answers SET persona=$3, emoji=$4, title=$5, opener=$6, advice=$7, closer=$8 WHERE post_id=$1 AND position=$2`,
        [post.id, i, a.persona, a.emoji, a.title, a.opener, a.advice, a.closer]);
    }
  }

  console.log(`Added ${added} demo posts (${skipped} already there), retired ${gone.rowCount + goneNamed.rowCount} older example posts, demo reactions on ${older.length} older demo posts, ${panelCount} ready-made advice panels, ${answers} new Advice Corner answers.`);
}

/** Changes whenever the content files change. */
async function contentVersion() {
  const h = crypto.createHash('sha256');
  for (const f of (await fs.readdir(dir)).sort()) h.update(f).update(await fs.readFile(path.join(dir, f)));
  return h.digest('hex').slice(0, 16);
}

const MAX_TRIES = 5;
let settled = false;
/**
 * Called every minute by the server's background jobs. Loads this version of
 * the content once per database: one server claims it, a failed or interrupted
 * load is tried again later, and after that this does nothing.
 */
export async function loadExampleContentOnce(load = loadExampleContent) {
  if (settled) return false;
  const version = await contentVersion();
  const claim = await one(
    `INSERT INTO content_loads(version) VALUES ($1)
     ON CONFLICT (version) DO UPDATE SET status='working', attempts=content_loads.attempts+1, updated_at=now()
       WHERE content_loads.attempts < ${MAX_TRIES} AND (content_loads.status='failed' OR (content_loads.status='working' AND content_loads.updated_at < now() - interval '10 minutes'))
     RETURNING version`, [version]);
  if (!claim) {
    const row = await one(`SELECT status, attempts FROM content_loads WHERE version=$1`, [version]);
    settled = row?.status === 'done' || (row?.status === 'failed' && row.attempts >= MAX_TRIES);
    return false;
  }
  try {
    await load();
    await query(`UPDATE content_loads SET status='done', error=NULL, updated_at=now() WHERE version=$1`, [version]);
    settled = true;
    return true;
  } catch (e) {
    await query(`UPDATE content_loads SET status='failed', error=$2, updated_at=now() WHERE version=$1`, [version, String(e.message).slice(0, 300)]);
    throw e;
  }
}
