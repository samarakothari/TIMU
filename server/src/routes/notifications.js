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
  mentions: ['mention'],
  replies: ['comment', 'reply'],
  reactions: ['reaction', 'comment_reaction'],
  follows: ['follow', 'follow_request', 'follow_accept'],
  system: ['system', 'moderation', 'appeal', 'badge', 'poll_ended'],
};

notifications.get('/', ah(async (req, res) => {
  const { cursor, filter } = z.object({ cursor: z.coerce.number().int().min(0).default(0), filter: z.enum(Object.keys(GROUPS)).default('all') }).parse(req.query);
  const types = GROUPS[filter];
  const rows = await many(
    `SELECT * FROM notifications WHERE user_id=$1 AND type NOT IN ('community_post','community_role','community_join','chat_mention') ${types ? 'AND type = ANY($3::text[])' : ''} ORDER BY created_at DESC LIMIT 31 OFFSET $2`,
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

/** Inbox = messages from the TIMU team. Chats between members live in /chats. */
inbox.get('/', ah(async (req, res) => {
  const system = await many(`SELECT * FROM system_messages WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50`, [req.user.id]);
  res.json({
    system: system.map((m) => ({ id: m.id, title: m.title, body: m.body, actionId: m.action_id, read: !!m.read_at, createdAt: m.created_at })),
  });
}));

inbox.post('/system/read', ah(async (req, res) => {
  await query(`UPDATE system_messages SET read_at=now() WHERE user_id=$1 AND read_at IS NULL`, [req.user.id]);
  res.json({ ok: true });
}));

inbox.get('/unread', ah(async (req, res) => {
  const r = await one(`SELECT count(*)::int AS c FROM system_messages WHERE user_id=$1 AND read_at IS NULL`, [req.user.id]);
  res.json({ unread: r.c });
}));
