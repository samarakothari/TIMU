import { Router } from 'express';
import { z } from 'zod';
import { one, many, query } from '../db/index.js';
import { ah, bad, forbidden, notFound } from '../lib/errors.js';
import { requireActive } from '../lib/auth.js';
import { hit } from '../lib/ratelimit.js';
import { uuid, reactionKind } from '../lib/validate.js';
import { hydrateComments } from '../lib/serialize.js';
import { hiddenAuthorFilter } from '../lib/visibility.js';
import { getVisiblePost, recountReactions } from '../lib/postsvc.js';
import { ADVICE_CATEGORY, ADVICE_TOPICS } from '../lib/content.js';
import { CRISIS_RESOURCES } from '../lib/moderation.js';
import { ai } from '../lib/ai.js';
import { panelsFor, runAdvice, serializeAnswer } from '../lib/advice.js';
import { runFeed } from './feed.js';

export const advice = Router();

// Anonymous questions, one at a time in the app: the panel's answers plus the most helpful human ones.
advice.get('/', ah(async (req, res) => {
  const q = z.object({
    topic: z.enum(Object.keys(ADVICE_TOPICS)).optional(),
    sort: z.enum(['helpful', 'new']).default('helpful'),
    cursor: z.coerce.number().int().min(0).max(5000).default(0),
    limit: z.coerce.number().int().min(1).max(20).default(10),
  }).parse(req.query);
  const feed = await runFeed(req.user, { tab: q.sort === 'new' ? 'latest' : 'advice', window: 'all', category: ADVICE_CATEGORY, tag: q.topic, cursor: q.cursor, limit: q.limit, full: true });
  const vid = req.user?.id || null;
  const panels = await panelsFor(feed.items.map((p) => p.id), req.user);
  for (const post of feed.items) {
    post.panel = panels.get(post.id) || null;
    const raw = await one(`SELECT id, author_id, is_anon FROM posts WHERE id=$1`, [post.id]);
    const rows = await many(
      `SELECT c.* FROM comments c WHERE c.post_id=$1 AND c.parent_id IS NULL AND c.status='published' AND ${hiddenAuthorFilter('c', '$2')}
       ORDER BY (COALESCE((c.reaction_counts->>'helpful')::int, 0) * 2 + c.reactions_total) DESC, c.created_at ASC LIMIT 3`,
      [post.id, vid],
    );
    post.answers = await hydrateComments(rows, req.user, raw);
  }
  res.json({ ...feed, topics: Object.entries(ADVICE_TOPICS).map(([key, t]) => ({ key, ...t })) });
}));

async function loadQuestion(id, viewer) {
  const p = await getVisiblePost(id, viewer);
  if (p.category_slug !== ADVICE_CATEGORY) throw notFound();
  return p;
}

advice.get('/:postId/panel', ah(async (req, res) => {
  const p = await loadQuestion(req.params.postId, req.user);
  const panel = (await panelsFor([p.id], req.user)).get(p.id) || null;
  res.json({ panel, support: panel?.status === 'care' ? CRISIS_RESOURCES : null });
}));

// The person who asked can call the panel back after a failure.
advice.post('/:postId/retry', requireActive, ah(async (req, res) => {
  const p = await loadQuestion(req.params.postId, req.user);
  if (p.author_id !== req.user.id) throw forbidden('Only the person who asked can do that.');
  if (!ai.enabled()) throw bad('The panel isn’t available yet. Real humans can still answer.', { code: 'ai_unavailable' });
  hit('adviceRetry', req.user.id);
  const run = await one(`UPDATE advice_runs SET status='pending', updated_at=now() WHERE post_id=$1 AND status='failed' RETURNING post_id`, [p.id]);
  if (!run) throw bad('The panel is already on it.');
  setImmediate(() => runAdvice(p.id).catch((e) => console.error('[advice]', e)));
  res.json({ panel: (await panelsFor([p.id], req.user)).get(p.id) });
}));

advice.post('/answers/:id/react', requireActive, ah(async (req, res) => {
  hit('react', req.user.id);
  const { kind } = z.object({ kind: reactionKind.nullable() }).parse(req.body);
  const a = await one(`SELECT * FROM advice_answers WHERE id=$1 AND status='published'`, [uuid.parse(req.params.id)]);
  if (!a) throw notFound('That advice isn’t available any more.');
  await loadQuestion(a.post_id, req.user);
  if (!kind) await query(`DELETE FROM advice_answer_reactions WHERE answer_id=$1 AND user_id=$2`, [a.id, req.user.id]);
  else await query(`INSERT INTO advice_answer_reactions(answer_id, user_id, kind) VALUES ($1,$2,$3) ON CONFLICT (answer_id, user_id) DO UPDATE SET kind=EXCLUDED.kind`, [a.id, req.user.id, kind]);
  await recountReactions('advice_answers', 'answer_id', 'advice_answer_reactions', a.id);
  res.json({ reactions: serializeAnswer(await one(`SELECT * FROM advice_answers WHERE id=$1`, [a.id]), kind).reactions });
}));
