import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { one, many, query } from '../db/index.js';
import { ah, bad, forbidden, notFound } from '../lib/errors.js';
import { requireAuth, requireActive } from '../lib/auth.js';
import { hit } from '../lib/ratelimit.js';
import { text, uuid, reactionKind } from '../lib/validate.js';
import { analyzeText, CRISIS_RESOURCES } from '../lib/moderation.js';
import { anonIdentity } from '../lib/anon.js';
import { hydrateComments } from '../lib/serialize.js';
import { afterAutoCheck, recountComments } from '../lib/safety.js';
import { notify } from '../lib/notify.js';
import { checkBadges } from '../lib/badges.js';
import { hiddenAuthorFilter } from '../lib/visibility.js';
import { getVisiblePost, assertCanInteract, notifyMentions, recountReactions } from '../lib/postsvc.js';
import { emitTo } from '../lib/realtime.js';

export const postComments = Router({ mergeParams: true });
export const comments = Router();
const MAX_DEPTH = 5;
const PREVIEW_REPLIES = 3;

const RELEVANT = `(c.reactions_total + c.replies_count * 2 + COALESCE((c.reaction_counts->>'helpful')::int, 0) * 2) DESC, c.created_at ASC`;

async function listComments(post, viewer, { parentId, sort, cursor, limit }) {
  const vid = viewer?.id || null;
  const order = sort === 'newest' ? 'c.created_at DESC' : sort === 'oldest' ? 'c.created_at ASC' : RELEVANT;
  const rows = await many(
    `SELECT c.* FROM comments c
     WHERE c.post_id=$1 AND c.parent_id IS NOT DISTINCT FROM $2
       AND (c.status='published' OR (c.status IN ('removed','deleted') AND c.replies_count > 0) OR (c.status='pending' AND c.author_id = $3::uuid))
       AND ${hiddenAuthorFilter('c', '$3')}
     ORDER BY ${order} LIMIT $4 OFFSET $5`,
    [post.id, parentId || null, vid, limit + 1, cursor],
  );
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  const items = await hydrateComments(page, viewer, post);
  return { items, nextCursor: hasMore ? cursor + limit : null };
}

postComments.get('/', ah(async (req, res) => {
  const q = z.object({
    sort: z.enum(['relevant', 'newest', 'oldest']).default('relevant'),
    parent: uuid.optional(),
    cursor: z.coerce.number().int().min(0).default(0),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }).parse(req.query);
  const post = await getVisiblePost(req.params.postId, req.user);
  const result = await listComments(post, req.user, { parentId: q.parent, sort: q.parent ? 'oldest' : q.sort, cursor: q.cursor, limit: q.limit });
  // Preload the first few replies of each top-level comment so threads read naturally.
  if (!q.parent) {
    for (const c of result.items) {
      if (c.repliesCount > 0) {
        c.replies = await listComments(post, req.user, { parentId: c.id, sort: 'oldest', cursor: 0, limit: PREVIEW_REPLIES });
      }
    }
  }
  res.json(result);
}));

postComments.post('/', requireActive, ah(async (req, res) => {
  hit('comment', req.user.id);
  const data = z.object({ body: text(1, 2000, 'Comment'), parentId: uuid.nullish(), anon: z.boolean().default(false) }).parse(req.body);
  const post = await getVisiblePost(req.params.postId, req.user);
  await assertCanInteract(req.user, post);
  let parent = null;
  if (data.parentId) {
    parent = await one(`SELECT * FROM comments WHERE id=$1 AND post_id=$2`, [data.parentId, post.id]);
    if (!parent || parent.status !== 'published') throw bad('That comment is no longer available to reply to.');
    const blocked = await one(`SELECT 1 FROM blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1 AND scope='full')`, [parent.author_id, req.user.id]);
    if (blocked) throw forbidden('You can’t reply to this comment.');
  }
  const recent = await many(`SELECT body FROM comments WHERE author_id=$1 AND created_at > now() - interval '10 minutes'`, [req.user.id]);
  const accountAgeHours = (Date.now() - new Date(req.user.created_at).getTime()) / 36e5;
  const mod = analyzeText(data.body, { kind: 'comment', recentBodies: recent.map((x) => x.body), accountAgeHours });
  if (mod.action === 'block') throw bad(mod.message, { code: 'moderation_blocked', reasons: mod.reasons });

  // The author of an anonymous post always stays anonymous in their own thread.
  const anon = data.anon || (post.is_anon && post.author_id === req.user.id);
  const anonName = anon ? anonIdentity(req.user.id, post.id).name : null;
  const status = mod.action === 'hold' ? 'pending' : 'published';
  const depth = parent ? Math.min(parent.depth + 1, MAX_DEPTH) : 0;
  // Replies beyond the maximum depth attach to the deepest allowed ancestor.
  const parentId = parent ? (parent.depth >= MAX_DEPTH ? parent.parent_id : parent.id) : null;
  const row = await one(
    `INSERT INTO comments(id, post_id, parent_id, depth, author_id, is_anon, anon_name, body, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [crypto.randomUUID(), post.id, parentId, depth, req.user.id, anon, anonName, data.body, status],
  );
  if (parentId) await query(`UPDATE comments SET replies_count = replies_count + 1 WHERE id=$1`, [parentId]);
  await recountComments(post.id);
  await afterAutoCheck(mod, { targetType: 'comment', targetId: row.id, ownerId: req.user.id, communityId: post.community_id, excerpt: data.body });

  if (status === 'published') {
    const notified = new Set();
    if (parent && parent.author_id !== req.user.id) {
      await notify({ userId: parent.author_id, type: 'reply', actorId: req.user.id, actorAnonName: anonName, postId: post.id, commentId: row.id, data: { excerpt: data.body.slice(0, 120) } });
      notified.add(parent.author_id);
    }
    if (!notified.has(post.author_id)) {
      await notify({ userId: post.author_id, type: 'comment', actorId: req.user.id, actorAnonName: anonName, postId: post.id, commentId: row.id, data: { excerpt: data.body.slice(0, 120) } });
    }
    await notifyMentions({ textValue: data.body, actor: req.user, actorAnonName: anonName, postId: post.id, commentId: row.id, communityId: post.community_id });
    const [publicView] = await hydrateComments([row], null, post);
    emitTo(`post:${post.id}`, 'comment:new', publicView);
    checkBadges(req.user.id, ['first_comment']);
  }
  const [comment] = await hydrateComments([row], req.user, post);
  res.status(201).json({ comment, moderation: status === 'pending' ? { held: true, message: mod.message } : null, support: mod.crisis ? CRISIS_RESOURCES : null });
}));

comments.patch('/:id', requireActive, ah(async (req, res) => {
  const { body } = z.object({ body: text(1, 2000, 'Comment') }).parse(req.body);
  const c = await one(`SELECT * FROM comments WHERE id=$1`, [uuid.parse(req.params.id)]);
  if (!c || c.status === 'deleted') throw notFound();
  if (c.author_id !== req.user.id) throw forbidden('You can only edit your own comments.');
  if (c.status === 'removed') throw forbidden('Removed comments can’t be edited.');
  const mod = analyzeText(body, { kind: 'comment' });
  if (mod.action === 'block') throw bad(mod.message, { code: 'moderation_blocked' });
  const status = mod.action === 'hold' ? 'pending' : c.status;
  const row = await one(`UPDATE comments SET body=$2, edited_at=now(), status=$3 WHERE id=$1 RETURNING *`, [c.id, body, status]);
  await afterAutoCheck(mod, { targetType: 'comment', targetId: c.id, ownerId: req.user.id, excerpt: body });
  if (status !== c.status) await recountComments(c.post_id);
  const post = await one(`SELECT * FROM posts WHERE id=$1`, [c.post_id]);
  const [comment] = await hydrateComments([row], req.user, post);
  emitTo(`post:${c.post_id}`, 'comment:edited', { id: c.id, body: status === 'published' ? body : null });
  res.json({ comment, support: mod.crisis ? CRISIS_RESOURCES : null });
}));

comments.delete('/:id', requireAuth, ah(async (req, res) => {
  const c = await one(`SELECT * FROM comments WHERE id=$1`, [uuid.parse(req.params.id)]);
  if (!c || c.status === 'deleted') throw notFound();
  if (c.author_id !== req.user.id) throw forbidden('You can only delete your own comments.');
  await query(`UPDATE comments SET status='deleted' WHERE id=$1`, [c.id]);
  await recountComments(c.post_id);
  emitTo(`post:${c.post_id}`, 'comment:removed', { id: c.id });
  res.json({ ok: true });
}));

comments.post('/:id/react', requireActive, ah(async (req, res) => {
  hit('react', req.user.id);
  const { kind } = z.object({ kind: reactionKind.nullable() }).parse(req.body);
  const c = await one(`SELECT * FROM comments WHERE id=$1 AND status='published'`, [uuid.parse(req.params.id)]);
  if (!c) throw notFound();
  const post = await getVisiblePost(c.post_id, req.user);
  await assertCanInteract(req.user, post);
  const blocked = await one(`SELECT 1 FROM blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1 AND scope='full')`, [c.author_id, req.user.id]);
  if (blocked) throw forbidden('You can’t interact with this comment.');
  const prev = await one(`SELECT kind FROM comment_reactions WHERE comment_id=$1 AND user_id=$2`, [c.id, req.user.id]);
  if (!kind) await query(`DELETE FROM comment_reactions WHERE comment_id=$1 AND user_id=$2`, [c.id, req.user.id]);
  else await query(`INSERT INTO comment_reactions(comment_id, user_id, kind) VALUES ($1,$2,$3) ON CONFLICT (comment_id, user_id) DO UPDATE SET kind=EXCLUDED.kind`, [c.id, req.user.id, kind]);
  await recountReactions('comments', 'comment_id', 'comment_reactions', c.id);
  if (kind && !prev) await notify({ userId: c.author_id, type: 'comment_reaction', actorId: req.user.id, postId: c.post_id, commentId: c.id, data: { kind } });
  if (kind === 'helpful') checkBadges(c.author_id, ['helpful_10', 'helpful_50']);
  const row = await one(`SELECT * FROM comments WHERE id=$1`, [c.id]);
  const [comment] = await hydrateComments([row], req.user, post);
  res.json({ reactions: comment.reactions });
}));

export { CRISIS_RESOURCES };
