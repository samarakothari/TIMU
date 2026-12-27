import { one, query } from '../db/index.js';
import { BADGES } from './content.js';
import { notify } from './notify.js';

const CHECKS = {
  first_post: (u) => one(`SELECT count(*)::int c FROM posts WHERE author_id=$1 AND status='published'`, [u]).then((r) => r.c >= 1),
  first_comment: (u) => one(`SELECT count(*)::int c FROM comments WHERE author_id=$1 AND status='published'`, [u]).then((r) => r.c >= 1),
  helpful_10: (u) => helpfulCount(u).then((c) => c >= 10),
  helpful_50: (u) => helpfulCount(u).then((c) => c >= 50),
  supporter: (u) => one(`SELECT count(*)::int c FROM post_reactions WHERE user_id=$1 AND kind='fire'`, [u]).then((r) => r.c >= 25),
  explorer: (u) => one(`SELECT count(*)::int c FROM category_follows WHERE user_id=$1`, [u]).then((r) => r.c >= 3),
  prompt_pal: (u) => one(`SELECT count(DISTINCT prompt_id)::int c FROM posts WHERE author_id=$1 AND prompt_id IS NOT NULL AND status='published'`, [u]).then((r) => r.c >= 5),
  pollster: (u) => one(`SELECT count(*)::int c FROM posts WHERE author_id=$1 AND type='poll' AND status='published'`, [u]).then((r) => r.c >= 1),
  first_invite: (u) => inviteCount(u).then((c) => c >= 1),
  invite_5: (u) => inviteCount(u).then((c) => c >= 5),
  guardian: (u) => one(`SELECT count(*)::int c FROM reports WHERE reporter_id=$1 AND status='actioned'`, [u]).then((r) => r.c >= 1),
};

const helpfulCount = (u) => one(
  `SELECT count(*)::int c FROM comment_reactions cr JOIN comments c ON c.id = cr.comment_id WHERE c.author_id=$1 AND cr.kind='helpful' AND cr.user_id <> $1`, [u],
).then((r) => r.c);

/** Friends who joined from someone's invite link and are still here. */
export const inviteCount = (u) => one(`SELECT count(*)::int c FROM users WHERE invited_by=$1 AND status IN ('active','suspended')`, [u]).then((r) => r.c);

/** Award any newly-earned badges. Badges reward kindness & participation, never volume rankings. */
export async function checkBadges(userId, keys) {
  try {
    for (const key of keys) {
      const has = await one(`SELECT 1 FROM user_badges WHERE user_id=$1 AND badge=$2`, [userId, key]);
      if (has || !CHECKS[key]) continue;
      if (await CHECKS[key](userId)) await award(userId, key);
    }
  } catch (e) {
    console.error('[badges]', e.message);
  }
}

export async function award(userId, key) {
  const r = await query(`INSERT INTO user_badges(user_id, badge) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [userId, key]);
  if (r.rowCount) await notify({ userId, type: 'badge', data: { badge: key, ...BADGES[key] } });
}
