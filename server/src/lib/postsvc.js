import { one, many } from '../db/index.js';
import { isStaff } from './auth.js';
import { notFound, forbidden } from './errors.js';
import { notify } from './notify.js';
import { hiddenAuthorFilter } from './visibility.js';

/** Load a post the viewer is allowed to see, or throw 404. */
export async function getVisiblePost(id, viewer) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound('This post isn’t available.');
  const vid = viewer?.id || null;
  const p = await one(`SELECT p.* FROM posts p WHERE p.id = $1 AND ${hiddenAuthorFilter('p', '$2')}`, [id, vid]);
  if (!p || p.status === 'deleted') throw notFound('This post isn’t available.');
  const mine = vid && p.author_id === vid;
  if (p.status === 'draft' && !mine) throw notFound('This post isn’t available.');
  if ((p.status === 'removed' || p.status === 'pending') && !mine && !isStaff(viewer) && !(await isCommunityMod(viewer, p.community_id))) {
    throw notFound('This post isn’t available.');
  }
  if (p.community_id) {
    const c = await one(`SELECT status FROM communities WHERE id=$1`, [p.community_id]);
    if (c?.status !== 'active' && !isStaff(viewer)) throw notFound('This post isn’t available.');
  }
  return p;
}

export async function isCommunityMod(viewer, communityId) {
  if (!viewer || !communityId) return false;
  if (isStaff(viewer)) return true;
  const m = await one(`SELECT 1 FROM community_members WHERE community_id=$1 AND user_id=$2 AND role IN ('moderator','owner') AND status='active'`, [communityId, viewer.id]);
  return !!m;
}

/** Can the viewer react/comment/vote on this post? (blocks + community bans + post state) */
export async function assertCanInteract(viewer, post) {
  if (post.status !== 'published') throw forbidden('This post isn’t open for interaction.');
  const blocked = await one(
    `SELECT 1 FROM blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1 AND scope='full')`,
    [post.author_id, viewer.id],
  );
  if (blocked) throw forbidden('You can’t interact with this post.');
  if (post.community_id) {
    const banned = await one(`SELECT 1 FROM community_members WHERE community_id=$1 AND user_id=$2 AND status='banned'`, [post.community_id, viewer.id]);
    if (banned) throw forbidden('You’ve been removed from this community.');
  }
}

const MENTION_RE = /(?:^|[^a-z0-9_.@])@([a-z0-9_.]{3,20})/gi;
export function extractMentions(textValue) {
  const set = new Set();
  for (const m of String(textValue || '').matchAll(MENTION_RE)) set.add(m[1].toLowerCase());
  return [...set].slice(0, 5);
}

/** Notify mentioned users, respecting their mention settings and blocks. */
export async function notifyMentions({ textValue, actor, actorAnonName, postId, commentId, communityId }) {
  const names = extractMentions(textValue);
  if (!names.length) return;
  const users = await many(`SELECT id, allow_mentions FROM users WHERE lower(username) = ANY($1::text[]) AND status IN ('active','suspended')`, [names]);
  for (const u of users) {
    if (u.id === actor.id || u.allow_mentions === 'none') continue;
    if (u.allow_mentions === 'following') {
      const f = await one(`SELECT 1 FROM follows WHERE follower_id=$1 AND followee_id=$2 AND status='active'`, [u.id, actor.id]);
      if (!f) continue;
    }
    await notify({ userId: u.id, type: 'mention', actorId: actor.id, actorAnonName, postId, commentId, communityId });
  }
}

export async function recountReactions(table, idCol, reactTable, id) {
  if (table === 'posts' || table === 'comments') {
    // Genuine reactions plus any fictional demo counts stored on the row.
    await one(
      `UPDATE ${table} p SET
         reaction_counts = COALESCE((SELECT jsonb_object_agg(k, n) FROM (
             SELECT k, sum(n)::int n FROM (
               SELECT kind k, count(*)::int n FROM ${reactTable} WHERE ${idCol}=$1 GROUP BY kind
               UNION ALL SELECT key, value::int FROM jsonb_each_text(p.demo_reaction_counts)
             ) u GROUP BY k) s), '{}'::jsonb),
         reactions_total = (SELECT count(*)::int FROM ${reactTable} WHERE ${idCol}=$1)
           + COALESCE((SELECT sum(value::int) FROM jsonb_each_text(p.demo_reaction_counts)), 0)::int
       WHERE id=$1 RETURNING id`,
      [id],
    );
    return;
  }
  await one(
    `UPDATE ${table} SET
       reaction_counts = COALESCE((SELECT jsonb_object_agg(kind, c) FROM (SELECT kind, count(*)::int c FROM ${reactTable} WHERE ${idCol}=$1 GROUP BY kind) s), '{}'::jsonb),
       reactions_total = (SELECT count(*)::int FROM ${reactTable} WHERE ${idCol}=$1)
     WHERE id=$1 RETURNING id`,
    [id],
  );
}
