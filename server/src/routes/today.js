import { Router } from 'express';
import { z } from 'zod';
import { one, many, query } from '../db/index.js';
import { ah, conflict } from '../lib/errors.js';
import { requireActive } from '../lib/auth.js';
import { hit } from '../lib/ratelimit.js';
import { hydratePosts } from '../lib/serialize.js';
import { hiddenAuthorFilter, livePostFilter } from '../lib/visibility.js';
import { TIMU_CATEGORY } from '../lib/content.js';

export const today = Router();

// What may be shown to everybody: a short, light story that nobody asked to keep
// private. Members' own stories need a few reactions first.
const FEATURABLE = `${livePostFilter('p')} AND p.category_slug='${TIMU_CATEGORY}' AND p.type <> 'poll' AND jsonb_array_length(p.images)=0 AND NOT p.content_warning
  AND EXISTS (SELECT 1 FROM users u WHERE u.id=p.author_id AND u.status='active' AND (p.is_anon OR NOT u.is_private))`;

/** Today's story id. Chosen once a day, and chosen again only if it stops being showable. */
async function todaysPick() {
  const current = await one(`SELECT d.post_id FROM daily_picks d JOIN posts p ON p.id=d.post_id WHERE d.day=current_date AND ${FEATURABLE}`);
  if (current) return current.post_id;
  const next = await one(
    `SELECT p.id FROM posts p WHERE ${FEATURABLE} AND length(p.body) BETWEEN 40 AND 420
       AND (p.is_demo OR p.is_editorial OR p.reactions_total >= 3)
       AND NOT EXISTS (SELECT 1 FROM daily_picks d WHERE d.post_id=p.id)
     ORDER BY (p.created_at > now() - interval '7 days') DESC, p.is_demo, p.reactions_total DESC, p.id LIMIT 1`);
  if (!next) return null;
  // Two people can arrive at midnight together: the first pick wins unless it is no longer showable.
  const row = await one(
    `INSERT INTO daily_picks(day, post_id) VALUES (current_date, $1)
     ON CONFLICT (day) DO UPDATE SET post_id = CASE
       WHEN EXISTS (SELECT 1 FROM posts p WHERE p.id=daily_picks.post_id AND ${FEATURABLE}) THEN daily_picks.post_id
       ELSE EXCLUDED.post_id END
     RETURNING post_id`, [next.id]);
  return row.post_id;
}

async function results(postId, viewer) {
  const mine = viewer ? (await one(`SELECT vote FROM daily_votes WHERE post_id=$1 AND user_id=$2`, [postId, viewer.id]))?.vote || null : null;
  if (!mine) return { mine: null, been: null, total: null }; // numbers appear after you've voted
  const n = await one(`SELECT count(*)::int AS total, (count(*) FILTER (WHERE vote='been'))::int AS been FROM daily_votes WHERE post_id=$1`, [postId]);
  return { mine, been: n.been, total: n.total };
}

today.get('/', ah(async (req, res) => {
  const id = await todaysPick();
  const rows = id ? await many(`SELECT p.* FROM posts p WHERE p.id=$2 AND ${hiddenAuthorFilter('p', '$1')}`, [req.user?.id || null, id]) : [];
  const [post] = await hydratePosts(rows, req.user);
  if (!post || post.mutedWordHit) return res.json({ post: null });
  res.json({ post, votes: await results(id, req.user) });
}));

today.post('/vote', requireActive, ah(async (req, res) => {
  hit('react', req.user.id);
  const { postId, vote } = z.object({ postId: z.string().uuid(), vote: z.enum(['been', 'never']) }).parse(req.body);
  if (postId !== await todaysPick()) throw conflict('That one’s finished. There’s a new TIMU of the day.');
  await query(`INSERT INTO daily_votes(post_id, user_id, vote) VALUES ($1,$2,$3) ON CONFLICT (post_id, user_id) DO UPDATE SET vote=EXCLUDED.vote`, [postId, req.user.id, vote]);
  res.json({ votes: await results(postId, req.user) });
}));
