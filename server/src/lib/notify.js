import { one, query, many } from '../db/index.js';
import { emitUser } from './realtime.js';
import { NOTIF_DEFAULTS } from './content.js';

// Which preference toggle controls each notification type.
const PREF_FOR = {
  follow: 'follows', follow_request: 'follows', follow_accept: 'follows',
  reaction: 'reactions', comment_reaction: 'reactions',
  comment: 'comments', reply: 'replies', mention: 'mentions',
  poll_ended: 'polls', community_post: 'community', community_role: 'community', community_join: 'community',
  chat_mention: 'messages', badge: 'badges', streak: 'badges', moderation: null, appeal: null, system: null,
};

/**
 * Create a notification and push it in real time. Respects the recipient's
 * preferences and blocks, never notifies people about their own actions, and
 * folds repeat reactions on the same item into one notification.
 */
export async function notify({ userId, type, actorId = null, actorAnonName = null, postId = null, commentId = null, communityId = null, data = {} }) {
  if (!userId || (actorId && actorId === userId)) return null;
  const recipient = await one(`SELECT id, status, notif_prefs FROM users WHERE id = $1`, [userId]);
  if (!recipient || recipient.status === 'deleted' || recipient.status === 'banned') return null;
  const pref = PREF_FOR[type];
  if (pref) {
    const prefs = { ...NOTIF_DEFAULTS, ...(recipient.notif_prefs || {}) };
    if (prefs[pref] === false) return null;
  }
  if (actorId) {
    const blocked = await one(`SELECT 1 FROM blocks WHERE (blocker_id=$1 AND blocked_id=$2 AND scope='full') OR (blocker_id=$2 AND blocked_id=$1 AND scope='full')`, [userId, actorId]);
    if (blocked) return null;
  }
  let row;
  if (type === 'reaction' || type === 'comment_reaction') {
    // Aggregate: bump an existing unread notification for the same target.
    row = await one(
      `UPDATE notifications SET actor_id=$3, actor_anon_name=$4, created_at=now(),
         data = jsonb_set(data, '{count}', to_jsonb(COALESCE((data->>'count')::int, 1) + 1)) || $5::jsonb
       WHERE id = (SELECT id FROM notifications WHERE user_id=$1 AND type=$2 AND read_at IS NULL AND
                   post_id IS NOT DISTINCT FROM $6 AND comment_id IS NOT DISTINCT FROM $7 ORDER BY created_at DESC LIMIT 1)
       RETURNING *`,
      [userId, type, actorId, actorAnonName, JSON.stringify({ kind: data.kind }), postId, commentId],
    );
  }
  if (!row) {
    row = await one(
      `INSERT INTO notifications(user_id, type, actor_id, actor_anon_name, post_id, comment_id, community_id, data)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [userId, type, actorId, actorAnonName, postId, commentId, communityId, JSON.stringify({ count: 1, ...data })],
    );
  }
  const [n] = await hydrateNotifications([row]);
  emitUser(userId, 'notification:new', n);
  emitUser(userId, 'notification:count', await unreadCount(userId));
  return n;
}

export async function unreadCount(userId) {
  const r = await one(`SELECT count(*)::int AS c FROM notifications WHERE user_id=$1 AND read_at IS NULL`, [userId]);
  return r.c;
}

export async function hydrateNotifications(rows) {
  if (!rows.length) return [];
  const actorIds = [...new Set(rows.filter((r) => r.actor_id && !r.actor_anon_name).map((r) => r.actor_id))];
  const postIds = [...new Set(rows.map((r) => r.post_id).filter(Boolean))];
  const commIds = [...new Set(rows.map((r) => r.community_id).filter(Boolean))];
  const [actors, posts, comms] = await Promise.all([
    actorIds.length ? many('SELECT id, username, display_name, avatar_url, avatar_emoji, avatar_color, status FROM users WHERE id = ANY($1::uuid[])', [actorIds]) : [],
    postIds.length ? many('SELECT id, title, body FROM posts WHERE id = ANY($1::uuid[])', [postIds]) : [],
    commIds.length ? many('SELECT id, slug, name, emoji FROM communities WHERE id = ANY($1::uuid[])', [commIds]) : [],
  ]);
  const am = new Map(actors.map((a) => [a.id, a]));
  const pm = new Map(posts.map((p) => [p.id, p]));
  const cm = new Map(comms.map((c) => [c.id, c]));
  return rows.map((r) => {
    const a = r.actor_anon_name ? null : am.get(r.actor_id);
    const p = pm.get(r.post_id);
    const c = cm.get(r.community_id);
    return {
      id: r.id,
      type: r.type,
      actor: r.actor_anon_name
        ? { anon: true, displayName: r.actor_anon_name }
        : a && a.status !== 'deleted' ? { username: a.username, displayName: a.display_name, avatarUrl: a.avatar_url, avatarEmoji: a.avatar_emoji, avatarColor: a.avatar_color } : null,
      post: p ? { id: p.id, title: p.title || p.body.slice(0, 80) } : null,
      commentId: r.comment_id,
      community: c ? { slug: c.slug, name: c.name, emoji: c.emoji } : null,
      data: r.data,
      read: !!r.read_at,
      createdAt: r.created_at,
    };
  });
}

/** Message from the TIMU team, shown in the Inbox and as a notification. */
export async function systemMessage(userId, title, body, actionId = null) {
  const row = await one(`INSERT INTO system_messages(user_id, title, body, action_id) VALUES ($1,$2,$3,$4) RETURNING *`, [userId, title, body, actionId]);
  emitUser(userId, 'inbox:system', { id: row.id, title, body, actionId, createdAt: row.created_at });
  await notify({ userId, type: 'system', data: { title, actionId } });
  return row;
}

export async function markRead(userId, ids) {
  if (ids?.length) await query(`UPDATE notifications SET read_at=now() WHERE user_id=$1 AND id = ANY($2::uuid[]) AND read_at IS NULL`, [userId, ids]);
  else await query(`UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL`, [userId]);
  emitUser(userId, 'notification:count', await unreadCount(userId));
}
