import { Router } from 'express';
import { z } from 'zod';
import { one, many, query } from '../db/index.js';
import { ah } from '../lib/errors.js';
import { requireAuth } from '../lib/auth.js';
import { hydrateNotifications, markRead, unreadCount } from '../lib/notify.js';
import { uuid } from '../lib/validate.js';

export const notifications = Router();
export const inbox = Router();
notifications.use(requireAuth);
inbox.use(requireAuth);

const GROUPS = {
  all: null,
  mentions: ['mention', 'chat_mention'],
  replies: ['comment', 'reply'],
  reactions: ['reaction', 'comment_reaction'],
  follows: ['follow', 'follow_request', 'follow_accept'],
  community: ['community_post', 'community_role', 'community_join'],
  system: ['system', 'moderation', 'appeal', 'badge', 'poll_ended'],
};

notifications.get('/', ah(async (req, res) => {
  const { cursor, filter } = z.object({ cursor: z.coerce.number().int().min(0).default(0), filter: z.enum(Object.keys(GROUPS)).default('all') }).parse(req.query);
  const types = GROUPS[filter];
  const rows = await many(
    `SELECT * FROM notifications WHERE user_id=$1 ${types ? 'AND type = ANY($3::text[])' : ''} ORDER BY created_at DESC LIMIT 31 OFFSET $2`,
    types ? [req.user.id, cursor, types] : [req.user.id, cursor],
  );
  res.json({ items: await hydrateNotifications(rows.slice(0, 30)), nextCursor: rows.length > 30 ? cursor + 30 : null, unread: await unreadCount(req.user.id) });
}));

notifications.get('/count', ah(async (req, res) => res.json({ unread: await unreadCount(req.user.id) })));

notifications.post('/read', ah(async (req, res) => {
  const { ids } = z.object({ ids: z.array(uuid).max(100).optional() }).parse(req.body || {});
  await markRead(req.user.id, ids);
  res.json({ ok: true });
}));

/**
 * Inbox = community group chats you belong to + messages from the TIMU team.
 * There are no private 1:1 messages on TIMU, by design.
 */
inbox.get('/', ah(async (req, res) => {
  const chats = await many(
    `SELECT c.id, c.slug, c.name, c.emoji, c.color, c.member_count,
       (SELECT row_to_json(x) FROM (SELECT cm.body, cm.created_at, u.display_name AS author FROM chat_messages cm JOIN users u ON u.id=cm.author_id
          WHERE cm.community_id=c.id AND cm.status='published' ORDER BY cm.created_at DESC LIMIT 1) x) AS last,
       (SELECT count(*)::int FROM chat_messages cm WHERE cm.community_id=c.id AND cm.status='published' AND cm.author_id <> $1
          AND cm.created_at > COALESCE((SELECT last_read_at FROM chat_reads r WHERE r.user_id=$1 AND r.community_id=c.id), m.joined_at)) AS unread
     FROM community_members m JOIN communities c ON c.id=m.community_id
     WHERE m.user_id=$1 AND m.status='active' AND c.status='active' AND c.chat_enabled
     ORDER BY COALESCE((SELECT max(created_at) FROM chat_messages cm WHERE cm.community_id=c.id), c.created_at) DESC`,
    [req.user.id],
  );
  const system = await many(`SELECT * FROM system_messages WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50`, [req.user.id]);
  res.json({
    chats: chats.map((c) => ({ id: c.id, slug: c.slug, name: c.name, emoji: c.emoji, color: c.color, memberCount: c.member_count, last: c.last, unread: c.unread })),
    system: system.map((m) => ({ id: m.id, title: m.title, body: m.body, actionId: m.action_id, read: !!m.read_at, createdAt: m.created_at })),
  });
}));

inbox.post('/system/read', ah(async (req, res) => {
  await query(`UPDATE system_messages SET read_at=now() WHERE user_id=$1 AND read_at IS NULL`, [req.user.id]);
  res.json({ ok: true });
}));

inbox.get('/unread', ah(async (req, res) => {
  const r = await one(
    `SELECT (SELECT count(*)::int FROM system_messages WHERE user_id=$1 AND read_at IS NULL) +
       COALESCE((SELECT sum(n)::int FROM (SELECT (SELECT count(*) FROM chat_messages cm WHERE cm.community_id=m.community_id AND cm.status='published' AND cm.author_id <> $1
          AND cm.created_at > COALESCE((SELECT last_read_at FROM chat_reads r WHERE r.user_id=$1 AND r.community_id=m.community_id), m.joined_at)) AS n
        FROM community_members m JOIN communities c ON c.id=m.community_id WHERE m.user_id=$1 AND m.status='active' AND c.chat_enabled AND c.status='active') s), 0) AS c`,
    [req.user.id],
  );
  res.json({ unread: r.c });
}));
