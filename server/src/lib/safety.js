import { one, query } from '../db/index.js';
import { safetyAlert } from './mail.js';
import { systemMessage } from './notify.js';
import { emitTo, emitUser } from './realtime.js';

export const AUTO_HIDE_THRESHOLD = 3;

/** Open a report raised by the automated filters (no reporter). */
export async function systemReport({ targetType, targetId, ownerId, communityId = null, reasons, priority, excerpt }) {
  const row = await one(
    `INSERT INTO reports(reporter_id, target_type, target_id, target_owner_id, community_id, reason, details, source, priority)
     VALUES (NULL,$1,$2,$3,$4,$5,$6,'system',$7) RETURNING *`,
    [targetType, targetId, ownerId, communityId, reasons.join(','), (excerpt || '').slice(0, 500), priority],
  );
  if (priority >= 3) {
    safetyAlert(`Automated ${priority >= 4 ? 'URGENT ' : ''}flag: ${reasons.join(', ')}`, [
      `Target: ${targetType} ${targetId}`,
      `Excerpt: ${(excerpt || '').slice(0, 300)}`,
    ]).catch(() => {});
  }
  return row;
}

/** Handle the result of analyzeText for a newly created item. */
export async function afterAutoCheck(result, { targetType, targetId, ownerId, communityId, excerpt }) {
  if (result.action === 'flag' || result.action === 'hold') {
    await systemReport({ targetType, targetId, ownerId, communityId, reasons: result.reasons, priority: result.priority, excerpt });
  }
}

export async function logAction({ actorId, targetUserId, targetType = null, targetId = null, communityId = null, action, reason = '', reportId = null, metadata = {}, appealable = true }) {
  return one(
    `INSERT INTO moderation_actions(actor_id, target_user_id, target_type, target_id, community_id, action, reason, report_id, metadata, appealable)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [actorId, targetUserId, targetType, targetId, communityId, action, reason, reportId, JSON.stringify(metadata), appealable],
  );
}

const TARGET_TABLE = { post: 'posts', comment: 'comments', dm_message: 'dm_messages', advice_answer: 'advice_answers' };

/** Look up a reportable target, returning its owner and community. */
export async function resolveTarget(type, id) {
  if (type === 'post') return one(`SELECT id, author_id AS owner_id, community_id, status, title || ' ' || body AS excerpt FROM posts WHERE id=$1`, [id]);
  if (type === 'comment') return one(`SELECT c.id, c.author_id AS owner_id, p.community_id, c.status, c.body AS excerpt, c.post_id FROM comments c JOIN posts p ON p.id=c.post_id WHERE c.id=$1`, [id]);
  if (type === 'dm_message') return one(`SELECT id, sender_id AS owner_id, conversation_id, NULL::uuid AS community_id, status, body AS excerpt FROM dm_messages WHERE id=$1`, [id]);
  if (type === 'advice_answer') return one(`SELECT id, NULL::uuid AS owner_id, NULL::uuid AS community_id, status, title || ' — ' || opener || ' ' || advice || ' ' || closer AS excerpt FROM advice_answers WHERE id=$1`, [id]);
  // Older group-chat reports stay readable.
  if (type === 'chat_message') return one(`SELECT id, author_id AS owner_id, community_id, status, body AS excerpt FROM chat_messages WHERE id=$1`, [id]);
  if (type === 'user') return one(`SELECT id, id AS owner_id, NULL::uuid AS community_id, status, username || ' ' || bio AS excerpt FROM users WHERE id=$1`, [id]);
  if (type === 'community') return one(`SELECT id, created_by AS owner_id, id AS community_id, status, name || ' ' || description AS excerpt FROM communities WHERE id=$1`, [id]);
  return null;
}

/** After a user report: hide content automatically once enough different people report it. */
export async function maybeAutoHide(type, id) {
  const table = TARGET_TABLE[type];
  if (!table || type === 'dm_message') return false; // only two people can see a chat
  const r = await one(`SELECT count(DISTINCT reporter_id)::int c FROM reports WHERE target_type=$1 AND target_id=$2 AND status='open' AND reporter_id IS NOT NULL`, [type, id]);
  if (r.c < AUTO_HIDE_THRESHOLD) return false;
  const res = await query(`UPDATE ${table} SET status='pending' WHERE id=$1 AND status='published'`, [id]);
  if (res.rowCount) {
    const t = await resolveTarget(type, id);
    if (type === 'comment') await recountComments(t.post_id);
    await logAction({ actorId: null, targetUserId: t?.owner_id, targetType: type, targetId: id, action: 'auto_hide', reason: `Hidden pending review after ${r.c} reports`, appealable: false });
  }
  return res.rowCount > 0;
}

/** Remove a piece of content and tell its author (with an appeal option). */
export async function removeContent({ type, id, actorId, reason, reportId = null, communityId = null, notifyOwner = true }) {
  const table = TARGET_TABLE[type];
  const t = await resolveTarget(type, id);
  if (!t || !table) return null;
  if (type === 'post') await query(`UPDATE posts SET status='removed', removed_reason=$2, is_pinned=false WHERE id=$1`, [id, reason]);
  else await query(`UPDATE ${table} SET status='removed' WHERE id=$1`, [id]);
  if (type === 'comment') {
    await recountComments(t.post_id);
    emitTo(`post:${t.post_id}`, 'comment:removed', { id });
  }
  if (type === 'dm_message') {
    const c = await one(`SELECT user_a, user_b FROM conversations WHERE id=$1`, [t.conversation_id]);
    for (const u of [c.user_a, c.user_b]) emitUser(u, 'dm:removed', { id, conversationId: t.conversation_id, status: 'removed' });
  }
  const action = await logAction({ actorId, targetUserId: t.owner_id, targetType: type, targetId: id, communityId, action: 'remove', reason, reportId, metadata: { excerpt: (t.excerpt || '').slice(0, 200) } });
  if (notifyOwner && t.owner_id) {
    const label = { post: 'post', comment: 'comment', dm_message: 'chat message' }[type];
    await systemMessage(t.owner_id, `Your ${label} was removed`,
      `A TIMU moderator removed your ${label} for: ${reason}.\n\n"${(t.excerpt || '').trim().slice(0, 160)}"\n\nIf you think this was a mistake, you can appeal from Settings → Account standing.`,
      action.id);
  }
  return action;
}

export async function restoreContent({ type, id, actorId, reason = 'Restored after review' }) {
  const table = TARGET_TABLE[type];
  if (!table) return null;
  const t = await resolveTarget(type, id);
  if (!t) return null;
  if (type === 'post') await query(`UPDATE posts SET status='published', removed_reason=NULL WHERE id=$1 AND status IN ('removed','pending')`, [id]);
  else await query(`UPDATE ${table} SET status='published' WHERE id=$1 AND status IN ('removed','pending')`, [id]);
  if (type === 'comment') await recountComments(t.post_id);
  return logAction({ actorId, targetUserId: t.owner_id, targetType: type, targetId: id, action: 'restore', reason, appealable: false });
}

export const recountComments = (postId) =>
  query(`UPDATE posts SET comments_count = (SELECT count(*) FROM comments WHERE post_id=$1 AND status='published') WHERE id=$1`, [postId]);
