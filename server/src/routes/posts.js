import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { one, many, query } from '../db/index.js';
import { ah, bad, forbidden, notFound } from '../lib/errors.js';
import { requireAuth, requireActive } from '../lib/auth.js';
import { hit } from '../lib/ratelimit.js';
import { postInput, postReactionKind, uuid, text, tag, purpose, image } from '../lib/validate.js';
import { analyzeText, CRISIS_RESOURCES } from '../lib/moderation.js';
import { anonIdentity } from '../lib/anon.js';
import { hydratePosts } from '../lib/serialize.js';
import { ADVICE_CATEGORY } from '../lib/content.js';
import { afterAutoCheck } from '../lib/safety.js';
import { notify } from '../lib/notify.js';
import { checkBadges } from '../lib/badges.js';
import { getVisiblePost, assertCanInteract, notifyMentions, recountReactions, isCommunityMod } from '../lib/postsvc.js';
import { emitTo } from '../lib/realtime.js';

const r = Router();

async function resolvePlacement(data, user) {
  let category = null;
  let community = null;
  if (data.categorySlug) {
    category = await one(`SELECT * FROM categories WHERE slug=$1 AND is_active`, [data.categorySlug]);
    if (!category) throw bad('Pick a valid category.', { field: 'categorySlug' });
  }
  if (data.communitySlug) {
    community = await one(`SELECT * FROM communities WHERE lower(slug)=lower($1) AND status='active'`, [data.communitySlug]);
    if (!community) throw bad('That community doesn’t exist.', { field: 'communitySlug' });
    const m = await one(`SELECT status FROM community_members WHERE community_id=$1 AND user_id=$2`, [community.id, user.id]);
    if (!m) throw forbidden('Join the community to post in it.');
    if (m.status === 'banned') throw forbidden('You’ve been removed from this community.');
  }
  // Every published post needs one primary category, even when it's shared to a community.
  if (!category && !data.draft) throw bad('Choose a category for your post before publishing.', { field: 'categorySlug' });
  return { category, community };
}

async function validateImages(images, userId) {
  if (!images.length) return;
  const owned = await many(`SELECT url FROM uploads WHERE user_id=$1 AND url = ANY($2::text[])`, [userId, images.map((i) => i.url)]);
  if (owned.length !== new Set(images.map((i) => i.url)).size) throw bad('One of the images could not be found. Try uploading it again.');
}

function checkShape(data) {
  const hasContent = data.title || data.body || data.images.length || data.poll;
  if (!hasContent && !data.draft) throw bad('Write something before posting.', { field: 'body' });
  if (data.type === 'poll' && !data.poll) throw bad('Add at least two poll options.', { field: 'poll' });
  if (data.type !== 'poll' && data.poll) data.poll = null;
  if (data.type === 'image' && !data.images.length && !data.draft) throw bad('Add a photo to your post.', { field: 'images' });
  if (data.type === 'poll' && !data.title && !data.body && !data.draft) throw bad('Ask a question for your poll.', { field: 'title' });
}

async function screen(user, data, excludeId = null) {
  const recent = await many(`SELECT body FROM posts WHERE author_id=$1 AND created_at > now() - interval '24 hours' AND status <> 'draft' AND id IS DISTINCT FROM $2`, [user.id, excludeId]);
  const accountAgeHours = (Date.now() - new Date(user.created_at).getTime()) / 36e5;
  const combined = [data.title, data.body, ...(data.poll?.options || []), (data.tags || []).join(' ')].filter(Boolean).join('\n');
  const result = analyzeText(combined, { kind: 'post', recentBodies: data.body ? recent.map((x) => x.body) : [], accountAgeHours });
  if (result.action === 'block') {
    throw bad(result.message, { code: 'moderation_blocked', reasons: result.reasons });
  }
  return result;
}

// Create a post (or save a draft).
r.post('/', requireActive, ah(async (req, res) => {
  const user = req.user;
  const data = postInput.parse(req.body);
  checkShape(data);
  if (!data.draft) hit('post', user.id);
  const { category, community } = await resolvePlacement(data, user);
  await validateImages(data.images, user.id);
  const mod = data.draft ? { action: 'allow', reasons: [], crisis: false, contentWarning: false } : await screen(user, data);
  if (data.promptId) {
    const pr = await one(`SELECT id FROM prompts WHERE id=$1`, [data.promptId]);
    if (!pr) data.promptId = null;
  }

  const id = crypto.randomUUID();
  if (category?.slug === ADVICE_CATEGORY) data.anon = true; // Advice Corner questions are always anonymous
  const anonName = data.anon ? anonIdentity(user.id, id).name : null;
  const status = data.draft ? 'draft' : mod.action === 'hold' ? 'pending' : 'published';
  const row = await one(
    `INSERT INTO posts(id, author_id, is_anon, anon_name, category_slug, community_id, type, purpose, title, body, tags, images, status, content_warning, prompt_id, poll_ends_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
    [id, user.id, data.anon, anonName, category?.slug || null, community?.id || null, data.type, data.purpose, data.title, data.body,
      [...new Set(data.tags)], JSON.stringify(data.images), status, mod.contentWarning, data.promptId || null,
      data.poll ? new Date(Date.now() + data.poll.durationHours * 36e5) : null],
  );
  if (data.poll) {
    for (const [i, label] of data.poll.options.entries()) {
      await query(`INSERT INTO poll_options(post_id, label, position) VALUES ($1,$2,$3)`, [id, label, i]);
    }
  }
  if (status !== 'draft') await onPublished(row, user, mod);
  const [post] = await hydratePosts([row], user);
  res.status(201).json({
    post,
    moderation: mod.action === 'hold' ? { held: true, message: mod.message } : null,
    support: mod.crisis ? CRISIS_RESOURCES : null,
  });
}));

async function onPublished(row, user, mod) {
  if (row.community_id) await query(`UPDATE communities SET post_count = post_count + 1 WHERE id=$1`, [row.community_id]);
  await afterAutoCheck(mod, { targetType: 'post', targetId: row.id, ownerId: user.id, communityId: row.community_id, excerpt: `${row.title}\n${row.body}` });
  if (row.status === 'published') {
    await notifyMentions({ textValue: `${row.title} ${row.body}`, actor: user, actorAnonName: row.anon_name, postId: row.id, communityId: row.community_id });
    if (row.community_id) {
      const mods = await many(`SELECT user_id FROM community_members WHERE community_id=$1 AND role IN ('moderator','owner') AND status='active' LIMIT 20`, [row.community_id]);
      for (const m of mods) await notify({ userId: m.user_id, type: 'community_post', actorId: user.id, actorAnonName: row.anon_name, postId: row.id, communityId: row.community_id });
    }
  }
  checkBadges(user.id, ['first_post', 'pollster', 'prompt_pal']);
}

r.get('/:id', ah(async (req, res) => {
  const p = await getVisiblePost(req.params.id, req.user);
  const [post] = await hydratePosts([p], req.user);
  res.json({ post });
}));

// Explicit schema (no defaults) so a partial edit never blanks untouched fields.
const editSchema = z.object({
  title: text(0, 140, 'Title').optional(),
  body: text(0, 5000, 'Post').optional(),
  purpose: purpose.optional(),
  categorySlug: z.string().max(40).nullish(),
  tags: z.array(tag).max(6, 'Up to 6 tags.').optional(),
  images: z.array(image).max(4, 'Up to 4 images per post.').optional(),
});

r.patch('/:id', requireActive, ah(async (req, res) => {
  const p = await one(`SELECT * FROM posts WHERE id=$1`, [uuid.parse(req.params.id)]);
  if (!p || p.status === 'deleted') throw notFound();
  if (p.author_id !== req.user.id) throw forbidden('You can only edit your own posts.');
  if (p.status === 'removed') throw forbidden('Removed posts can’t be edited. You can appeal the decision instead.');
  const data = editSchema.parse(req.body);
  const merged = {
    title: data.title ?? p.title, body: data.body ?? p.body, tags: data.tags ?? p.tags, images: data.images ?? p.images,
    purpose: data.purpose ?? p.purpose, categorySlug: data.categorySlug !== undefined ? data.categorySlug : p.category_slug,
  };
  if (data.categorySlug !== undefined && data.categorySlug) {
    const c = await one(`SELECT slug FROM categories WHERE slug=$1 AND is_active`, [data.categorySlug]);
    if (!c) throw bad('Pick a valid category.', { field: 'categorySlug' });
  }
  // Advice Corner is anonymous-only, so named posts can't be moved in (or advice moved out).
  if ((merged.categorySlug === ADVICE_CATEGORY) !== (p.category_slug === ADVICE_CATEGORY) && p.status !== 'draft') {
    throw bad('Advice Corner questions stay in Advice Corner. Ask a new question there instead.', { field: 'categorySlug' });
  }
  if (p.status !== 'draft' && !merged.categorySlug) throw bad('Posts need a category. Pick one before saving.', { field: 'categorySlug' });
  if (data.images) await validateImages(data.images, req.user.id);
  let mod = { action: 'allow', reasons: [], contentWarning: p.content_warning };
  if (p.status !== 'draft') {
    if (!merged.title && !merged.body && !merged.images.length && p.type !== 'poll') throw bad('Posts can’t be empty.');
    mod = await screen(req.user, merged, p.id);
  }
  const newStatus = p.status === 'published' && mod.action === 'hold' ? 'pending' : p.status;
  const row = await one(
    `UPDATE posts SET title=$2, body=$3, tags=$4, images=$5, purpose=$6, category_slug=$7, content_warning=$8, status=$9,
       edited_at = CASE WHEN status='draft' THEN NULL ELSE now() END, updated_at=now() WHERE id=$1 RETURNING *`,
    [p.id, merged.title, merged.body, [...new Set(merged.tags)], JSON.stringify(merged.images), merged.purpose, merged.categorySlug, mod.contentWarning, newStatus],
  );
  if (p.status !== 'draft') await afterAutoCheck(mod, { targetType: 'post', targetId: p.id, ownerId: req.user.id, communityId: p.community_id, excerpt: `${row.title}\n${row.body}` });
  const [post] = await hydratePosts([row], req.user);
  res.json({ post, moderation: mod.action === 'hold' ? { held: true, message: mod.message } : null, support: mod.crisis ? CRISIS_RESOURCES : null });
}));

// Publish a saved draft.
r.post('/:id/publish', requireActive, ah(async (req, res) => {
  const p = await one(`SELECT * FROM posts WHERE id=$1 AND author_id=$2 AND status='draft'`, [uuid.parse(req.params.id), req.user.id]);
  if (!p) throw notFound('Draft not found.');
  hit('post', req.user.id);
  const data = { title: p.title, body: p.body, tags: p.tags, images: p.images, poll: null, draft: false, type: p.type, categorySlug: p.category_slug, communitySlug: null };
  if (!p.category_slug) throw bad('Choose a category before publishing.', { field: 'categorySlug' });
  if (!p.title && !p.body && !p.images.length) throw bad('Write something before posting.');
  const mod = await screen(req.user, data, p.id);
  const status = mod.action === 'hold' ? 'pending' : 'published';
  const anon = p.is_anon || p.category_slug === ADVICE_CATEGORY; // Advice Corner questions are always anonymous
  const row = await one(`UPDATE posts SET status=$2, content_warning=$3, is_anon=$4, anon_name=COALESCE(anon_name, $5), created_at=now(), updated_at=now() WHERE id=$1 RETURNING *`,
    [p.id, status, mod.contentWarning, anon, anon ? anonIdentity(req.user.id, p.id).name : null]);
  await onPublished(row, req.user, mod);
  const [post] = await hydratePosts([row], req.user);
  res.json({ post, moderation: mod.action === 'hold' ? { held: true, message: mod.message } : null, support: mod.crisis ? CRISIS_RESOURCES : null });
}));

r.delete('/:id', requireAuth, ah(async (req, res) => {
  const p = await one(`SELECT * FROM posts WHERE id=$1`, [uuid.parse(req.params.id)]);
  if (!p || p.status === 'deleted') throw notFound();
  if (p.author_id !== req.user.id) throw forbidden('You can only delete your own posts.');
  await query(`UPDATE posts SET status='deleted', is_pinned=false WHERE id=$1`, [p.id]);
  if (p.community_id && p.status === 'published') await query(`UPDATE communities SET post_count = GREATEST(post_count-1,0) WHERE id=$1`, [p.community_id]);
  res.json({ ok: true });
}));

r.post('/:id/react', requireActive, ah(async (req, res) => {
  hit('react', req.user.id);
  const { kind } = z.object({ kind: postReactionKind.nullable() }).parse(req.body);
  const p = await getVisiblePost(req.params.id, req.user);
  await assertCanInteract(req.user, p);
  const prev = await one(`SELECT kind FROM post_reactions WHERE post_id=$1 AND user_id=$2`, [p.id, req.user.id]);
  if (!kind) await query(`DELETE FROM post_reactions WHERE post_id=$1 AND user_id=$2`, [p.id, req.user.id]);
  else await query(`INSERT INTO post_reactions(post_id, user_id, kind) VALUES ($1,$2,$3) ON CONFLICT (post_id, user_id) DO UPDATE SET kind=EXCLUDED.kind`, [p.id, req.user.id, kind]);
  await recountReactions('posts', 'post_id', 'post_reactions', p.id);
  if (kind && !prev) await notify({ userId: p.author_id, type: 'reaction', actorId: req.user.id, postId: p.id, data: { kind } });
  if (kind === 'fire') checkBadges(req.user.id, ['supporter']);
  const fresh = await one(`SELECT reaction_counts, reactions_total FROM posts WHERE id=$1`, [p.id]);
  emitTo(`post:${p.id}`, 'post:reactions', { postId: p.id, counts: fresh.reaction_counts, total: fresh.reactions_total });
  const [post] = await hydratePosts([{ ...p, ...fresh }], req.user);
  res.json({ reactions: post.reactions });
}));

r.post('/:id/bookmark', requireAuth, ah(async (req, res) => {
  const p = await getVisiblePost(req.params.id, req.user);
  const del = await query(`DELETE FROM bookmarks WHERE user_id=$1 AND post_id=$2`, [req.user.id, p.id]);
  let bookmarked = false;
  if (!del.rowCount) { await query(`INSERT INTO bookmarks(user_id, post_id) VALUES ($1,$2)`, [req.user.id, p.id]); bookmarked = true; }
  await query(`UPDATE posts SET bookmarks_count = (SELECT count(*) FROM bookmarks WHERE post_id=$1) WHERE id=$1`, [p.id]);
  res.json({ bookmarked });
}));

r.post('/:id/share', ah(async (req, res) => {
  const p = await getVisiblePost(req.params.id, req.user);
  hit('react', req.user?.id || req.ip);
  const row = await one(`UPDATE posts SET shares_count = shares_count + 1 WHERE id=$1 RETURNING shares_count`, [p.id]);
  res.json({ sharesCount: row.shares_count });
}));

r.post('/:id/vote', requireActive, ah(async (req, res) => {
  const { optionId } = z.object({ optionId: uuid }).parse(req.body);
  const p = await getVisiblePost(req.params.id, req.user);
  if (p.type !== 'poll') throw bad('This post isn’t a poll.');
  await assertCanInteract(req.user, p);
  if (p.poll_ends_at && new Date(p.poll_ends_at) <= new Date()) throw bad('This poll has closed.');
  const opt = await one(`SELECT id FROM poll_options WHERE id=$1 AND post_id=$2`, [optionId, p.id]);
  if (!opt) throw bad('Invalid option.');
  const ins = await query(`INSERT INTO poll_votes(post_id, user_id, option_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [p.id, req.user.id, optionId]);
  if (!ins.rowCount) throw bad('You already voted in this poll.');
  await query(`UPDATE poll_options SET votes = votes + 1 WHERE id=$1`, [optionId]);
  const [post] = await hydratePosts([p], req.user);
  emitTo(`post:${p.id}`, 'post:poll', { postId: p.id });
  res.json({ poll: post.poll });
}));

// Hide or block the author of a post. Works for anonymous posts without ever revealing who wrote them.
r.post('/:id/author-action', requireAuth, ah(async (req, res) => {
  const { action } = z.object({ action: z.enum(['mute', 'block']) }).parse(req.body);
  const p = await getVisiblePost(req.params.id, req.user);
  if (p.author_id === req.user.id) throw bad('That’s your own post.');
  const scope = p.is_anon ? 'anon' : 'full';
  const label = p.is_anon ? `${p.anon_name} · “${(p.title || p.body).slice(0, 40)}”` : null;
  if (action === 'mute') {
    await query(`INSERT INTO mutes(muter_id, muted_id, scope, label) VALUES ($1,$2,$3,$4) ON CONFLICT (muter_id, muted_id) DO NOTHING`, [req.user.id, p.author_id, scope, label]);
  } else {
    await query(`INSERT INTO blocks(blocker_id, blocked_id, scope, label) VALUES ($1,$2,$3,$4) ON CONFLICT (blocker_id, blocked_id) DO UPDATE SET scope = CASE WHEN blocks.scope='full' THEN 'full' ELSE EXCLUDED.scope END`, [req.user.id, p.author_id, scope, label]);
    if (scope === 'full') await query(`DELETE FROM follows WHERE (follower_id=$1 AND followee_id=$2) OR (follower_id=$2 AND followee_id=$1)`, [req.user.id, p.author_id]);
  }
  res.json({ ok: true });
}));

// Community moderators & staff: pin / unpin.
r.post('/:id/pin', requireAuth, ah(async (req, res) => {
  const { pinned } = z.object({ pinned: z.boolean() }).parse(req.body);
  const p = await one(`SELECT * FROM posts WHERE id=$1 AND status='published'`, [uuid.parse(req.params.id)]);
  if (!p?.community_id) throw notFound();
  if (!(await isCommunityMod(req.user, p.community_id))) throw forbidden();
  await query(`UPDATE posts SET is_pinned=$2 WHERE id=$1`, [p.id, pinned]);
  res.json({ pinned });
}));

export default r;
