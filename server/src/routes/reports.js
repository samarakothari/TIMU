import { Router } from 'express';
import { z } from 'zod';
import { one, many, query } from '../db/index.js';
import { ah, bad, notFound, conflict, forbidden } from '../lib/errors.js';
import { requireAuth } from '../lib/auth.js';
import { hit } from '../lib/ratelimit.js';
import { text, uuid } from '../lib/validate.js';
import { REPORT_REASONS, REASON_PRIORITY } from '../lib/moderation.js';
import { resolveTarget, maybeAutoHide } from '../lib/safety.js';
import { safetyAlert } from '../lib/mail.js';

export const reports = Router();
export const appeals = Router();
reports.use(requireAuth);
appeals.use(requireAuth);

reports.get('/reasons', (_req, res) => res.json({ reasons: REPORT_REASONS }));

reports.post('/', ah(async (req, res) => {
  hit('report', req.user.id);
  const d = z.object({
    targetType: z.enum(['post', 'comment', 'user', 'dm_message', 'advice_answer']),
    targetId: uuid,
    reason: z.enum(Object.keys(REPORT_REASONS)),
    details: text(0, 1000, 'Details').default(''),
  }).parse(req.body);
  const t = await resolveTarget(d.targetType, d.targetId);
  // A chat message can still be reported after its sender deletes it, but only by the person who received it.
  if (d.targetType === 'dm_message' && t && !(await one(`SELECT 1 FROM conversations WHERE id=$1 AND $2 IN (user_a, user_b)`, [t.conversation_id, req.user.id]))) throw notFound('That content no longer exists.');
  if (!t || (t.status === 'deleted' && d.targetType !== 'dm_message')) throw notFound('That content no longer exists.');
  if (t.owner_id === req.user.id) throw bad('You can’t report your own content.');
  const priority = REASON_PRIORITY[d.reason] || 1;
  try {
    await query(
      `INSERT INTO reports(reporter_id, target_type, target_id, target_owner_id, community_id, reason, details, priority) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [req.user.id, d.targetType, d.targetId, t.owner_id, t.community_id, d.reason, d.details, priority],
    );
  } catch (e) {
    if (String(e.message).includes('reports_unique_reporter') || e.code === '23505') throw conflict('You’ve already reported this — our team will review it.');
    throw e;
  }
  const hidden = await maybeAutoHide(d.targetType, d.targetId);
  if (priority >= 3) {
    // Credible safety concerns are escalated to the safety inbox immediately.
    safetyAlert(`${REPORT_REASONS[d.reason]} reported (${d.targetType})`, [
      `Reason: ${REPORT_REASONS[d.reason]}`, `Target: ${d.targetType} ${d.targetId}`, `Excerpt: ${(t.excerpt || '').slice(0, 300)}`, `Details from reporter: ${d.details || '—'}`,
    ]).catch(() => {});
  }
  res.status(201).json({ ok: true, hidden });
}));

// Your account standing: moderation decisions about you, and your appeals.
appeals.get('/standing', ah(async (req, res) => {
  const actions = await many(
    `SELECT a.*, ap.id AS appeal_id, ap.status AS appeal_status, ap.response AS appeal_response
     FROM moderation_actions a LEFT JOIN appeals ap ON ap.action_id=a.id
     WHERE a.target_user_id=$1 AND a.action IN ('remove','warn','suspend','ban','community_ban') ORDER BY a.created_at DESC LIMIT 50`, [req.user.id]);
  res.json({
    status: req.user.status,
    suspendedUntil: req.user.suspended_until,
    strikes: req.user.strikes,
    actions: actions.map((a) => ({
      id: a.id, action: a.action, reason: a.reason, targetType: a.target_type, excerpt: a.metadata?.excerpt, createdAt: a.created_at,
      appealable: a.appealable && !a.appeal_id && Date.now() - new Date(a.created_at) < 30 * 864e5,
      appeal: a.appeal_id ? { id: a.appeal_id, status: a.appeal_status, response: a.appeal_response } : null,
    })),
  });
}));

appeals.post('/', ah(async (req, res) => {
  hit('appeal', req.user.id);
  const d = z.object({ actionId: uuid, message: text(10, 1000, 'Appeal') }).parse(req.body);
  const a = await one(`SELECT * FROM moderation_actions WHERE id=$1`, [d.actionId]);
  if (!a || a.target_user_id !== req.user.id) throw notFound();
  if (!a.appealable) throw forbidden('This decision can’t be appealed.');
  if (Date.now() - new Date(a.created_at) > 30 * 864e5) throw bad('Appeals must be made within 30 days.');
  if (await one(`SELECT 1 FROM appeals WHERE action_id=$1`, [a.id])) throw conflict('You’ve already appealed this decision.');
  const row = await one(`INSERT INTO appeals(user_id, action_id, message) VALUES ($1,$2,$3) RETURNING *`, [req.user.id, a.id, d.message]);
  // One appeal covers every action taken on the same report (e.g. remove + warn).
  if (a.report_id) await query(`UPDATE moderation_actions SET appealable=false WHERE report_id=$1 AND target_user_id=$2 AND id<>$3`, [a.report_id, req.user.id, a.id]);
  res.status(201).json({ appeal: { id: row.id, status: row.status } });
}));
