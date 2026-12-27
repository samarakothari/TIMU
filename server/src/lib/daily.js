import crypto from 'node:crypto';
import { z } from 'zod';
import { one, many, query } from '../db/index.js';
import { config } from '../config.js';
import { ai, AiError } from './ai.js';
import { analyzeText } from './moderation.js';
import { hashPassword } from './auth.js';
import { systemMessage } from './notify.js';
import { ADVICE_CATEGORY, TIMU_CATEGORY } from './content.js';
import { tag as tagSchema } from './validate.js';

/**
 * Daily TIMUs: once a day, AI drafts a fresh batch across the categories.
 * Drafts are checked by the safety filters and against everything already on
 * TIMU, then wait for a staff member (or publish straight away with
 * DAILY_TIMU_PUBLISH=auto). They are posted by one openly labelled TIMU
 * account, never by invented people.
 */
const schema = z.object({
  timus: z.array(z.object({
    category: z.string().describe('The category slug it was requested for'),
    title: z.string().describe('Short title, under 80 characters'),
    body: z.string().describe('The story itself'),
    tags: z.array(z.string()).describe('1-3 lowercase tags'),
  })),
});

const SYSTEM = `You write short funny stories for TIMU ("Today I Messed Up"), an app where people aged 13 to 22 read about embarrassing and relatable moments. The stories are published under TIMU's own name as fiction, so write them in the first person but never claim they are a real person's true account.

Each one should make someone think "oh no, that's me" and send it to a friend.
- One specific, believable moment with a small concrete detail nobody would think to invent. No moral at the end.
- Vary everything: length (one line up to about 130 words), structure, narrator, setting, who is embarrassed, where the joke lands. No two in a batch should open the same way. Some can be dialogue, a list, a timeline, or a single sentence.
- Plain, natural internet English. Avoid neat triplets, "little did I know", "plot twist", "the universe", "in that moment", and punchlines that explain themselves.
- For ${TIMU_CATEGORY}, start with "Today I messed up by".
- Never: cruelty, body or appearance jokes, slurs, swearing, sex, alcohol, drugs, self-harm, dieting, violence, politics, religion as the joke, real people, names of real schools, contact details, or named classmates.`;

const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
const shingles = (s) => { const w = words(s); const out = new Set(); for (let i = 0; i + 3 <= w.length; i += 1) out.add(w.slice(i, i + 3).join(' ')); return out; };
/** True when two texts share a lot of the same three-word phrases. */
export function tooSimilar(a, b) {
  const [x, y] = [shingles(a), shingles(b)];
  if (!x.size || !y.size) return words(a).join(' ') === words(b).join(' ');
  let both = 0;
  for (const s of x) if (y.has(s)) both += 1;
  return both / Math.min(x.size, y.size) > 0.35;
}

async function writeDrafts(day) {
  const cats = await many(`SELECT slug, name, description FROM categories WHERE is_active AND slug <> $1 ORDER BY sort`, [ADVICE_CATEGORY]);
  // Start at a different category each day so all of them get their turn.
  const offset = Math.floor(new Date(day).getTime() / 864e5) * config.daily.count;
  const wanted = Array.from({ length: config.daily.count + 4 }, (_, i) => cats[(offset + i) % cats.length]);
  const existing = [
    ...await many(`SELECT title, body FROM posts WHERE status='published' AND category_slug <> $1 ORDER BY created_at DESC LIMIT 1500`, [ADVICE_CATEGORY]),
    ...await many(`SELECT title, body FROM daily_drafts ORDER BY created_at DESC LIMIT 500`),
  ];
  const recent = await many(`SELECT title, left(body, 90) AS b FROM daily_drafts ORDER BY created_at DESC LIMIT 60`);
  const out = await ai.generate({
    system: SYSTEM, schema, effort: 'medium',
    prompt: `Write ${wanted.length} new stories, one for each line, in this order:\n${wanted.map((c, i) => `${i + 1}. ${c.slug}: ${c.description}`).join('\n')}`
      + (recent.length ? `\n\nUsed recently. Pick completely different situations:\n${recent.map((x) => `- ${x.title}: ${x.b}`).join('\n')}` : ''),
  });
  const slugs = new Set(cats.map((c) => c.slug));
  const good = [];
  for (const t of out.timus) {
    const draft = { category: t.category, title: t.title.trim().slice(0, 140), body: t.body.trim().slice(0, 2000), tags: [...new Set(t.tags.map((x) => tagSchema.safeParse(x)).filter((x) => x.success).map((x) => x.data))].slice(0, 3) };
    if (!slugs.has(draft.category) || draft.body.length < 20) continue;
    const mod = analyzeText(`${draft.title}\n${draft.body}\n${draft.tags.join(' ')}`, { kind: 'post' });
    if (mod.crisis || ['hold', 'block'].includes(mod.action)) continue;
    if ([...existing, ...good].some((e) => tooSimilar(e.body, draft.body))) continue;
    good.push({ ...draft, clean: mod.action === 'allow' });
    if (good.length === config.daily.count) break;
  }
  if (!good.length) throw new AiError('nothing_usable');
  return good;
}

/** The one account daily TIMUs are posted from. Created on first use, can't be logged into or messaged. */
async function editorialUser() {
  const found = await one(`SELECT * FROM users WHERE is_editorial LIMIT 1`);
  if (found) return found;
  const taken = await one(`SELECT 1 FROM users WHERE lower(username)='timu'`);
  await query(
    `INSERT INTO users(email, password_hash, username, display_name, bio, avatar_emoji, avatar_color, birth_date, onboarded, discoverable, allow_dms, is_editorial)
     VALUES ('originals@timu.invalid',$1,$2,'TIMU Originals','Stories written by TIMU with AI and checked before they go up. Not a real person, just very embarrassed.','🤦','#d946ef','2000-01-01',true,false,'none',true) ON CONFLICT DO NOTHING`,
    [await hashPassword(crypto.randomBytes(32).toString('hex')), taken ? 'timu.originals' : 'timu']);
  return one(`SELECT * FROM users WHERE is_editorial LIMIT 1`);
}

export async function publishDraft(id, reviewerId = null) {
  const author = await editorialUser();
  // Claiming the draft first means two reviewers can't publish it twice.
  const d = await one(`UPDATE daily_drafts SET status='published', reviewed_by=$2 WHERE id=$1 AND status='pending' RETURNING *`, [id, reviewerId]);
  if (!d) return null;
  const mod = analyzeText(`${d.title}\n${d.body}`, { kind: 'post' });
  const p = await one(
    `INSERT INTO posts(id, author_id, is_anon, category_slug, type, purpose, title, body, tags, status, content_warning, is_editorial)
     VALUES ($1,$2,false,$3,'text','laugh',$4,$5,$6,'published',$7,true) RETURNING id`,
    [crypto.randomUUID(), author.id, d.category_slug || 'other', d.title, d.body, d.tags, mod.contentWarning]);
  await query(`UPDATE daily_drafts SET post_id=$2 WHERE id=$1`, [d.id, p.id]);
  return p.id;
}

/** Runs at most once per UTC day across all servers. Failed runs retry a few times, half an hour apart. */
export async function runDaily(now = new Date()) {
  if (!config.daily.enabled || !ai.enabled() || now.getUTCHours() < config.daily.hourUtc) return null;
  const day = now.toISOString().slice(0, 10);
  const claim = await one(
    `INSERT INTO daily_runs(day) VALUES ($1) ON CONFLICT (day) DO UPDATE SET status='working', attempts=daily_runs.attempts+1, updated_at=now()
     WHERE daily_runs.attempts < 4 AND ((daily_runs.status='failed' AND daily_runs.updated_at < now() - interval '30 minutes')
       OR (daily_runs.status='working' AND daily_runs.updated_at < now() - interval '20 minutes')) RETURNING *`, [day]);
  if (!claim) return null;
  try {
    const drafts = await writeDrafts(day);
    let live = 0;
    for (const d of drafts) {
      const row = await one(`INSERT INTO daily_drafts(day, category_slug, title, body, tags) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [day, d.category, d.title, d.body, d.tags]);
      if (config.daily.publish === 'auto' && d.clean) { await publishDraft(row.id); live += 1; }
    }
    await query(`UPDATE daily_runs SET status='done', drafts=$2, error=NULL, updated_at=now() WHERE day=$1`, [day, drafts.length]);
    if (drafts.length > live) {
      for (const s of await many(`SELECT id FROM users WHERE role IN ('admin','moderator') AND status='active' LIMIT 20`)) {
        await systemMessage(s.id, `${drafts.length - live} new TIMUs are waiting for you`, 'Today’s batch is written. Read it and publish the good ones at /admin/daily.');
      }
    }
    return { drafts: drafts.length, published: live };
  } catch (e) {
    const why = e instanceof AiError ? e.message : 'unexpected';
    console.error('[daily]', why === 'unexpected' ? e : why);
    await query(`UPDATE daily_runs SET status='failed', error=$2, updated_at=now() WHERE day=$1`, [day, why]);
    return { error: why };
  }
}
