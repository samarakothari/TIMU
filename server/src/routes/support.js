import { Router } from 'express';
import { z } from 'zod';
import { one, many, query } from '../db/index.js';
import { ah, bad, notFound } from '../lib/errors.js';
import { requireStaff } from '../lib/auth.js';
import { hit } from '../lib/ratelimit.js';
import { text, email, uuid } from '../lib/validate.js';
import { safetyAlert } from '../lib/mail.js';
import { systemMessage } from '../lib/notify.js';

export const SUPPORT_TOPICS = {
  account: 'Account & login',
  safety: 'Safety concern',
  bug: 'Something is broken',
  appeal: 'Question about a moderation decision',
  privacy: 'Privacy or data request',
  feedback: 'Feedback & ideas',
  other: 'Something else',
};

export const support = Router();

support.get('/topics', (_req, res) => res.json({ topics: SUPPORT_TOPICS }));

// Anyone (signed in or not) can contact the team. Signed-in replies arrive in the Inbox.
support.post('/', ah(async (req, res) => {
  hit('support', req.user?.id || req.ip);
  const d = z.object({
    topic: z.enum(Object.keys(SUPPORT_TOPICS)),
    message: text(10, 2000, 'Message'),
    email: z.union([email, z.literal('')]).default(''),
  }).parse(req.body);
  if (!req.user && !d.email) throw bad('Add an email so we can reply.', { field: 'email' });
  const row = await one(`INSERT INTO support_tickets(user_id, email, topic, message) VALUES ($1,$2,$3,$4) RETURNING id`,
    [req.user?.id || null, d.email || req.user?.email || '', d.topic, d.message]);
  if (d.topic === 'safety') safetyAlert('Safety concern via support form', [`Ticket: ${row.id}`, `Message: ${d.message.slice(0, 600)}`]).catch(() => {});
  res.status(201).json({ ok: true, id: row.id });
}));

export const supportAdmin = Router();
supportAdmin.use(requireStaff);

supportAdmin.get('/', ah(async (req, res) => {
  const { status } = z.object({ status: z.enum(['open', 'closed']).default('open') }).parse(req.query);
  const rows = await many(`SELECT t.*, u.username FROM support_tickets t LEFT JOIN users u ON u.id=t.user_id WHERE t.status=$1 ORDER BY t.created_at ${status === 'open' ? 'ASC' : 'DESC'} LIMIT 100`, [status]);
  const admin = req.user.role === 'admin';
  res.json({ items: rows.map((t) => ({ id: t.id, topic: t.topic, topicLabel: SUPPORT_TOPICS[t.topic], message: t.message, status: t.status, staffNote: t.staff_note, username: t.username, email: admin ? t.email : undefined, hasAccount: !!t.user_id, createdAt: t.created_at, closedAt: t.closed_at })), topics: SUPPORT_TOPICS });
}));

supportAdmin.post('/:id', ah(async (req, res) => {
  const d = z.object({ status: z.enum(['open', 'closed']), note: text(0, 1000, 'Note').default(''), reply: text(0, 2000, 'Reply').default('') }).parse(req.body);
  const t = await one(`UPDATE support_tickets SET status=$2, staff_note=$3, closed_at = CASE WHEN $2='closed' THEN now() ELSE NULL END WHERE id=$1 RETURNING *`, [uuid.parse(req.params.id), d.status, d.note]);
  if (!t) throw notFound();
  if (d.reply && t.user_id) await systemMessage(t.user_id, 'Reply from the TIMU team', d.reply);
  res.json({ ok: true });
}));
