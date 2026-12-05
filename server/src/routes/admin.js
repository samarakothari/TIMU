import { Router } from 'express';
import { z } from 'zod';
import { one, many, query } from '../db/index.js';
import { ah, bad, forbidden, notFound } from '../lib/errors.js';
import { requireStaff, requireAdmin, ageFrom } from '../lib/auth.js';
import { text, uuid, color, emoji } from '../lib/validate.js';
import { publicUser } from '../lib/serialize.js';
import { removeContent, restoreContent, logAction, resolveTarget } from '../lib/safety.js';
import { systemMessage, notify } from '../lib/notify.js';
import { kickUser } from '../lib/realtime.js';
import { award } from '../lib/badges.js';
import { REPORT_REASONS } from '../lib/moderation.js';
import { serializeCategory } from './feed.js';

const r = Router();
r.use(requireStaff);

// ---------- Analytics ----------
r.get('/stats', ah(async (_req, res) => {
  const totals = await one(`SELECT
    (SELECT count(*)::int FROM users WHERE status <> 'deleted') AS users,
    (SELECT count(*)::int FROM users WHERE created_at > now() - interval '7 days' AND status <> 'deleted') AS new_users_week,
    (SELECT count(DISTINCT user_id)::int FROM activity_days WHERE day = current_date) AS dau,
    (SELECT count(DISTINCT user_id)::int FROM activity_days WHERE day > current_date - 7) AS wau,
    (SELECT count(DISTINCT user_id)::int FROM activity_days WHERE day > current_date - 30) AS mau,
    (SELECT count(*)::int FROM posts WHERE status='published') AS posts,
    (SELECT count(*)::int FROM posts WHERE status='published' AND is_anon) AS anon_posts,
    (SELECT count(*)::int FROM comments WHERE status='published') AS comments,
    (SELECT count(*)::int FROM post_reactions) + (SELECT count(*)::int FROM comment_reactions) AS reactions,
    (SELECT count(*)::int FROM communities WHERE status='active') AS communities,
    (SELECT count(*)::int FROM reports WHERE status='open') AS open_reports,
    (SELECT count(*)::int FROM reports WHERE status='open' AND priority >= 3) AS urgent_reports,
    (SELECT count(*)::int FROM posts WHERE status='pending') + (SELECT count(*)::int FROM comments WHERE status='pending') AS pending,
    (SELECT count(*)::int FROM appeals WHERE status='pending') AS pending_appeals,
    (SELECT count(*)::int FROM users WHERE status='suspended') AS suspended,
    (SELECT count(*)::int FROM users WHERE status='banned') AS banned,
    (SELECT count(*)::int FROM support_tickets WHERE status='open') AS open_tickets`);
  const growth = await many(`SELECT d::date AS day,
      (SELECT count(*)::int FROM users u WHERE u.created_at::date = d::date) AS signups,
      (SELECT count(DISTINCT a.user_id)::int FROM activity_days a WHERE a.day = d::date) AS active,
      (SELECT count(*)::int FROM posts p WHERE p.created_at::date = d::date AND p.status IN ('published','removed','pending')) AS posts
    FROM generate_series(current_date - 29, current_date, interval '1 day') d ORDER BY d`);
  const categories = await many(`SELECT c.slug, c.name, c.emoji, c.color,
      (SELECT count(*)::int FROM posts p WHERE p.category_slug=c.slug AND p.status='published' AND p.created_at > now() - interval '30 days') AS posts,
      (SELECT count(*)::int FROM comments cm JOIN posts p ON p.id=cm.post_id WHERE p.category_slug=c.slug AND cm.status='published' AND cm.created_at > now() - interval '30 days') AS comments,
      (SELECT count(*)::int FROM category_follows f WHERE f.category_slug=c.slug) AS followers
    FROM categories c ORDER BY c.sort`);
  const communities = await many(`SELECT c.slug, c.name, c.emoji, c.member_count, c.post_count, c.status,
      (SELECT count(*)::int FROM posts p WHERE p.community_id=c.id AND p.created_at > now() - interval '7 days') AS posts_week,
      (SELECT count(*)::int FROM chat_messages m WHERE m.community_id=c.id AND m.created_at > now() - interval '7 days') AS chat_week,
      (SELECT count(*)::int FROM reports rp WHERE rp.community_id=c.id AND rp.status='open') AS open_reports
    FROM communities c ORDER BY c.member_count DESC LIMIT 20`);
  const ages = await many(`SELECT (date_part('year', age(birth_date)))::int AS age, count(*)::int n FROM users WHERE status <> 'deleted' GROUP BY 1 ORDER BY 1`);
  const reasons = await many(`SELECT reason, count(*)::int n FROM reports WHERE created_at > now() - interval '30 days' GROUP BY reason ORDER BY n DESC LIMIT 10`);
  res.json({ totals, growth, categories, communities, ages, reasons });
}));

// ---------- Moderation queue ----------
r.get('/reports', ah(async (req, res) => {
  const q = z.object({ status: z.enum(['open', 'actioned', 'dismissed']).default('open'), type: z.enum(['all', 'post', 'comment', 'user', 'community', 'chat_message']).default('all'), source: z.enum(['all', 'user', 'system']).default('all') }).parse(req.query);
  const params = [q.status];
  let where = 'r.status = $1';
  if (q.type !== 'all') { params.push(q.type); where += ` AND r.target_type = $${params.length}`; }
  if (q.source !== 'all') { params.push(q.source); where += ` AND r.source = $${params.length}`; }
  const groups = await many(
    `SELECT r.target_type, r.target_id, max(r.priority) AS priority, count(*)::int AS reports, min(r.created_at) AS first_at, max(r.created_at) AS last_at,
       array_agg(DISTINCT r.reason) AS reasons, array_agg(DISTINCT r.source) AS sources,
       array_remove(array_agg(DISTINCT NULLIF(r.details, '')), NULL) AS details, max(r.target_owner_id::text) AS owner_id, max(r.resolution) AS resolution
     FROM reports r WHERE ${where} GROUP BY r.target_type, r.target_id ORDER BY priority DESC, first_at ASC LIMIT 100`, params);
  const items = [];
  for (const g of groups) {
    const t = await resolveTarget(g.target_type, g.target_id);
    const owner = g.owner_id ? await one(`SELECT * FROM users WHERE id=$1`, [g.owner_id]) : null;
    let context = null;
    if (g.target_type === 'post') context = await one(`SELECT is_anon, anon_name, category_slug, title, body, images, status FROM posts WHERE id=$1`, [g.target_id]);
    if (g.target_type === 'comment') context = await one(`SELECT c.is_anon, c.anon_name, c.post_id, c.body, c.status, p.title AS post_title FROM comments c JOIN posts p ON p.id=c.post_id WHERE c.id=$1`, [g.target_id]);
    items.push({
      targetType: g.target_type, targetId: g.target_id, priority: g.priority, reports: g.reports, reasons: g.reasons, sources: g.sources, details: g.details.slice(0, 5),
      firstAt: g.first_at, lastAt: g.last_at, resolution: g.resolution,
      excerpt: t?.excerpt?.slice(0, 600) || '(deleted)', status: t?.status, context,
      // Who wrote anonymous content is only revealed through /admin/content (which is logged);
      // account-level actions still apply to the real author server-side.
      owner: owner && !context?.is_anon ? { ...publicUser(owner), status: owner.status, strikes: owner.strikes, age: ageFrom(owner.birth_date), createdAt: owner.created_at } : null,
      anonAuthor: !!context?.is_anon,
    });
  }
  res.json({ items, reasons: REPORT_REASONS });
}));

const resolveSchema = z.object({
  targetType: z.enum(['post', 'comment', 'user', 'community', 'chat_message']),
  targetId: uuid,
  decision: z.enum(['dismiss', 'remove', 'restore', 'warn', 'suspend', 'ban']),
  reason: text(3, 300, 'Reason'),
  days: z.number().int().min(1).max(365).optional(),
  alsoRemove: z.boolean().default(true),
});

async function warnUser(userId, actorId, reason, reportId) {
  await query(`UPDATE users SET strikes = strikes + 1 WHERE id=$1`, [userId]);
  const a = await logAction({ actorId, targetUserId: userId, action: 'warn', reason, reportId });
  await systemMessage(userId, 'A warning about your account', `Our moderators found that something you shared broke the Community Guidelines: ${reason}.\n\nPlease review the guidelines. Repeated issues can lead to a suspension. You can appeal from Settings → Account standing.`, a.id);
  return a;
}

export async function suspendUser(userId, actorId, reason, days, reportId = null) {
  const until = new Date(Date.now() + days * 864e5);
  await query(`UPDATE users SET status='suspended', suspended_until=$2, strikes = strikes + 1 WHERE id=$1 AND status <> 'banned'`, [userId, until]);
  const a = await logAction({ actorId, targetUserId: userId, action: 'suspend', reason, reportId, metadata: { days, until } });
  await systemMessage(userId, `Your account is suspended for ${days} day${days > 1 ? 's' : ''}`, `Reason: ${reason}.\n\nWhile suspended you can read TIMU but can't post, comment, react or chat. Suspension ends ${until.toUTCString()}. You can appeal from Settings → Account standing.`, a.id);
  return a;
}

async function banUser(userId, actorId, reason, reportId) {
  await query(`UPDATE users SET status='banned' WHERE id=$1`, [userId]);
  await query(`DELETE FROM sessions WHERE user_id=$1`, [userId]);
  await kickUser(userId);
  return logAction({ actorId, targetUserId: userId, action: 'ban', reason, reportId });
}

r.post('/reports/resolve', ah(async (req, res) => {
  const d = resolveSchema.parse(req.body);
  const t = await resolveTarget(d.targetType, d.targetId);
  if (!t) throw notFound();
  const ownerId = t.owner_id;
  const owner = ownerId ? await one(`SELECT role FROM users WHERE id=$1`, [ownerId]) : null;
  if (['suspend', 'ban'].includes(d.decision) && owner?.role === 'admin') throw forbidden('Admins can’t be suspended or banned here.');
  if (d.decision === 'ban' && req.user.role !== 'admin') throw forbidden('Only admins can ban accounts.');
  const first = await one(`SELECT id FROM reports WHERE target_type=$1 AND target_id=$2 AND status='open' ORDER BY created_at LIMIT 1`, [d.targetType, d.targetId]);
  const reportId = first?.id || null;
  const contentType = ['post', 'comment', 'chat_message'].includes(d.targetType);

  if (d.decision === 'dismiss') {
    // Dismissing also republishes content that was auto-hidden by reports or filters.
    if (contentType && t.status === 'pending') await restoreContent({ type: d.targetType, id: d.targetId, actorId: req.user.id, reason: 'Reviewed — no violation' });
    await logAction({ actorId: req.user.id, targetUserId: ownerId, targetType: d.targetType, targetId: d.targetId, action: 'dismiss', reason: d.reason, reportId, appealable: false });
  } else if (d.decision === 'restore') {
    if (!contentType) throw bad('Only content can be restored.');
    await restoreContent({ type: d.targetType, id: d.targetId, actorId: req.user.id, reason: d.reason });
  } else {
    if (contentType && (d.decision === 'remove' || d.alsoRemove) && t.status !== 'removed') {
      await removeContent({ type: d.targetType, id: d.targetId, actorId: req.user.id, reason: d.reason, reportId, notifyOwner: d.decision === 'remove' });
    }
    if (d.targetType === 'community' && (d.decision === 'remove' || d.alsoRemove)) {
      await query(`UPDATE communities SET status='removed' WHERE id=$1`, [d.targetId]);
      await logAction({ actorId: req.user.id, targetUserId: ownerId, targetType: 'community', targetId: d.targetId, action: 'community_remove', reason: d.reason, reportId });
    }
    if (ownerId && d.decision === 'warn') await warnUser(ownerId, req.user.id, d.reason, reportId);
    if (ownerId && d.decision === 'suspend') await suspendUser(ownerId, req.user.id, d.reason, d.days || 3, reportId);
    if (ownerId && d.decision === 'ban') await banUser(ownerId, req.user.id, d.reason, reportId);
  }
  const status = d.decision === 'dismiss' || d.decision === 'restore' ? 'dismissed' : 'actioned';
  const reporters = await many(`UPDATE reports SET status=$3, resolved_by=$4, resolved_at=now(), resolution=$5 WHERE target_type=$1 AND target_id=$2 AND status='open' RETURNING reporter_id`,
    [d.targetType, d.targetId, status, req.user.id, `${d.decision}: ${d.reason}`]);
  // Close the loop with reporters (without revealing details about the other person).
  for (const rep of reporters) {
    if (!rep.reporter_id) continue;
    await notify({ userId: rep.reporter_id, type: 'moderation', data: { outcome: status, message: status === 'actioned' ? 'Thanks for your report — we took action.' : 'Thanks for your report — we reviewed it and it didn’t break our guidelines.' } });
    if (status === 'actioned') await award(rep.reporter_id, 'guardian');
  }
  res.json({ ok: true });
}));

// ---------- Users ----------
r.get('/users', ah(async (req, res) => {
  const q = z.object({ q: z.string().max(100).optional(), status: z.enum(['all', 'active', 'suspended', 'banned']).default('all'), cursor: z.coerce.number().int().min(0).default(0) }).parse(req.query);
  const params = [q.cursor];
  const where = [`status <> 'deleted'`];
  if (q.status !== 'all') { params.push(q.status); where.push(`status = $${params.length}`); }
  if (q.q) { params.push(`%${q.q.replace(/[%_]/g, '')}%`); where.push(`(username ILIKE $${params.length} OR display_name ILIKE $${params.length} OR email ILIKE $${params.length})`); }
  const rows = await many(`SELECT u.*, (SELECT count(*)::int FROM reports r WHERE r.target_owner_id=u.id) AS reports_against,
      (SELECT count(*)::int FROM posts p WHERE p.author_id=u.id AND p.status='published') AS post_count
    FROM users u WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT 51 OFFSET $1`, params);
  const canSeeEmail = req.user.role === 'admin';
  res.json({
    items: rows.slice(0, 50).map((u) => ({ ...publicUser(u), email: canSeeEmail ? u.email : undefined, role: u.role, status: u.status, suspendedUntil: u.suspended_until, strikes: u.strikes, age: ageFrom(u.birth_date), createdAt: u.created_at, lastActiveAt: u.last_active_at, reportsAgainst: u.reports_against, postCount: u.post_count })),
    nextCursor: rows.length > 50 ? q.cursor + 50 : null,
  });
}));

r.post('/users/:id/action', ah(async (req, res) => {
  const d = z.object({ action: z.enum(['warn', 'suspend', 'unsuspend', 'ban', 'unban', 'role']), reason: text(3, 300, 'Reason'), days: z.number().int().min(1).max(365).optional(), role: z.enum(['user', 'moderator', 'admin']).optional() }).parse(req.body);
  const u = await one(`SELECT * FROM users WHERE id=$1`, [uuid.parse(req.params.id)]);
  if (!u || u.status === 'deleted') throw notFound();
  if (u.id === req.user.id) throw bad('You can’t moderate your own account.');
  if (u.role === 'admin' && d.action !== 'role') throw forbidden('Admins can’t be moderated here.');
  if (['ban', 'unban', 'role'].includes(d.action) && req.user.role !== 'admin') throw forbidden('Only admins can do that.');
  if (d.action === 'warn') await warnUser(u.id, req.user.id, d.reason);
  if (d.action === 'suspend') await suspendUser(u.id, req.user.id, d.reason, d.days || 3);
  if (d.action === 'unsuspend') {
    await query(`UPDATE users SET status='active', suspended_until=NULL WHERE id=$1 AND status='suspended'`, [u.id]);
    const a = await logAction({ actorId: req.user.id, targetUserId: u.id, action: 'unsuspend', reason: d.reason, appealable: false });
    await systemMessage(u.id, 'Your suspension was lifted', `Reason: ${d.reason}. Welcome back!`, a.id);
  }
  if (d.action === 'ban') await banUser(u.id, req.user.id, d.reason);
  if (d.action === 'unban') {
    await query(`UPDATE users SET status='active', suspended_until=NULL WHERE id=$1 AND status='banned'`, [u.id]);
    await logAction({ actorId: req.user.id, targetUserId: u.id, action: 'unban', reason: d.reason, appealable: false });
  }
  if (d.action === 'role') {
    if (!d.role) throw bad('Pick a role.');
    await query(`UPDATE users SET role=$2 WHERE id=$1`, [u.id, d.role]);
    await logAction({ actorId: req.user.id, targetUserId: u.id, action: 'role_change', reason: d.reason, metadata: { role: d.role }, appealable: false });
  }
  res.json({ ok: true });
}));

r.get('/users/:id', ah(async (req, res) => {
  const u = await one(`SELECT * FROM users WHERE id=$1`, [uuid.parse(req.params.id)]);
  if (!u) throw notFound();
  const [actions, reportsAgainst, recentPosts] = await Promise.all([
    many(`SELECT a.*, x.username AS actor FROM moderation_actions a LEFT JOIN users x ON x.id=a.actor_id WHERE a.target_user_id=$1 ORDER BY a.created_at DESC LIMIT 50`, [u.id]),
    many(`SELECT reason, count(*)::int n FROM reports WHERE target_owner_id=$1 GROUP BY reason ORDER BY n DESC`, [u.id]),
    many(`SELECT id, title, body, is_anon, status, created_at FROM posts WHERE author_id=$1 ORDER BY created_at DESC LIMIT 20`, [u.id]),
  ]);
  res.json({
    user: { ...publicUser(u), email: req.user.role === 'admin' ? u.email : undefined, role: u.role, status: u.status, strikes: u.strikes, age: ageFrom(u.birth_date), createdAt: u.created_at, suspendedUntil: u.suspended_until, bio: u.bio },
    actions: actions.map((a) => ({ id: a.id, action: a.action, reason: a.reason, actor: a.actor || 'system', targetType: a.target_type, createdAt: a.created_at })),
    reportsAgainst,
    recentPosts: recentPosts.map((p) => ({ id: p.id, title: p.title || p.body.slice(0, 80), isAnon: p.is_anon, status: p.status, createdAt: p.created_at })),
  });
}));

// ---------- Appeals ----------
r.get('/appeals', ah(async (req, res) => {
  const { status } = z.object({ status: z.enum(['pending', 'upheld', 'overturned']).default('pending') }).parse(req.query);
  const rows = await many(
    `SELECT ap.*, a.action, a.reason, a.target_type, a.target_id, a.metadata, a.created_at AS action_at, u.username, u.display_name, u.avatar_emoji, u.avatar_color, u.id AS uid, u.status AS ustatus
     FROM appeals ap JOIN moderation_actions a ON a.id=ap.action_id JOIN users u ON u.id=ap.user_id WHERE ap.status=$1 ORDER BY ap.created_at LIMIT 100`, [status]);
  res.json({ items: rows.map((x) => ({ id: x.id, message: x.message, status: x.status, response: x.response, createdAt: x.created_at, action: { action: x.action, reason: x.reason, targetType: x.target_type, targetId: x.target_id, excerpt: x.metadata?.excerpt, createdAt: x.action_at }, user: { id: x.uid, username: x.username, displayName: x.display_name, avatarEmoji: x.avatar_emoji, avatarColor: x.avatar_color, status: x.ustatus } })) });
}));

r.post('/appeals/:id', ah(async (req, res) => {
  const d = z.object({ decision: z.enum(['upheld', 'overturned']), response: text(3, 500, 'Response') }).parse(req.body);
  const ap = await one(`SELECT ap.*, a.action, a.target_type, a.target_id, a.target_user_id, a.report_id FROM appeals ap JOIN moderation_actions a ON a.id=ap.action_id WHERE ap.id=$1 AND ap.status='pending'`, [uuid.parse(req.params.id)]);
  if (!ap) throw notFound();
  await query(`UPDATE appeals SET status=$2, response=$3, reviewer_id=$4, resolved_at=now() WHERE id=$1`, [ap.id, d.decision, d.response, req.user.id]);
  // One report can produce several actions (e.g. remove + warn). An appeal covers all of them.
  const related = ap.report_id
    ? await many(`SELECT * FROM moderation_actions WHERE report_id=$1 AND target_user_id=$2 AND action IN ('remove','warn','suspend')`, [ap.report_id, ap.user_id])
    : [{ id: ap.action_id, action: ap.action, target_type: ap.target_type, target_id: ap.target_id }];
  if (ap.report_id) await query(`UPDATE moderation_actions SET appealable=false WHERE report_id=$1 AND id<>$2`, [ap.report_id, ap.action_id]);
  if (d.decision === 'overturned') {
    for (const a of related) {
      if (a.action === 'remove' && a.target_type) await restoreContent({ type: a.target_type, id: a.target_id, actorId: req.user.id, reason: 'Appeal overturned' });
      if (a.action === 'suspend') await query(`UPDATE users SET status='active', suspended_until=NULL WHERE id=$1 AND status='suspended'`, [ap.user_id]);
    }
    const strikes = related.filter((a) => ['warn', 'suspend'].includes(a.action)).length;
    if (strikes) await query(`UPDATE users SET strikes = GREATEST(strikes-$2,0) WHERE id=$1`, [ap.user_id, strikes]);
  }
  await logAction({ actorId: req.user.id, targetUserId: ap.user_id, action: d.decision === 'overturned' ? 'appeal_overturned' : 'appeal_upheld', reason: d.response, appealable: false, metadata: { appealId: ap.id } });
  await systemMessage(ap.user_id, d.decision === 'overturned' ? 'Your appeal was successful' : 'Your appeal was reviewed',
    d.decision === 'overturned' ? `We reversed our decision. ${d.response}` : `We reviewed your appeal and the original decision stands. ${d.response}`);
  res.json({ ok: true });
}));

// ---------- Moderation history ----------
r.get('/actions', ah(async (req, res) => {
  const { cursor } = z.object({ cursor: z.coerce.number().int().min(0).default(0) }).parse(req.query);
  const rows = await many(
    `SELECT a.*, x.username AS actor, t.username AS target, c.name AS community FROM moderation_actions a
     LEFT JOIN users x ON x.id=a.actor_id LEFT JOIN users t ON t.id=a.target_user_id LEFT JOIN communities c ON c.id=a.community_id
     ORDER BY a.created_at DESC LIMIT 51 OFFSET $1`, [cursor]);
  res.json({ items: rows.slice(0, 50).map((a) => ({ id: a.id, action: a.action, reason: a.reason, actor: a.actor || 'Auto-moderation', target: a.target, targetType: a.target_type, targetId: a.target_id, community: a.community, createdAt: a.created_at, excerpt: a.metadata?.excerpt })), nextCursor: rows.length > 50 ? cursor + 50 : null });
}));

// ---------- Categories ----------
r.get('/categories', ah(async (_req, res) => {
  const rows = await many(`SELECT c.*, (SELECT count(*)::int FROM category_follows f WHERE f.category_slug=c.slug) AS followers FROM categories c ORDER BY sort`);
  res.json({ items: rows.map(serializeCategory) });
}));

const catSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,30}$/).optional(),
  name: text(2, 40, 'Name').optional(), description: text(0, 200, 'Description').optional(), emoji: emoji.optional(), color: color.optional(),
  isActive: z.boolean().optional(), sensitive: z.boolean().optional(), sort: z.number().int().optional(), filters: z.array(z.string().regex(/^[a-z0-9-]{1,30}$/)).max(10).optional(),
});

r.post('/categories', requireAdmin, ah(async (req, res) => {
  const d = catSchema.required({ slug: true, name: true }).parse(req.body);
  const row = await one(`INSERT INTO categories(slug, name, description, emoji, color, sensitive, sort, filters) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING *`,
    [d.slug, d.name, d.description || '', d.emoji || '💬', d.color || '#fb7185', d.sensitive || false, d.sort ?? 99, d.filters || []]);
  if (!row) throw bad('That slug is already used.');
  await logAction({ actorId: req.user.id, action: 'category_create', reason: d.name, appealable: false });
  res.status(201).json({ category: serializeCategory(row) });
}));

r.patch('/categories/:slug', requireAdmin, ah(async (req, res) => {
  const d = catSchema.omit({ slug: true }).parse(req.body);
  const row = await one(`UPDATE categories SET name=COALESCE($2,name), description=COALESCE($3,description), emoji=COALESCE($4,emoji), color=COALESCE($5,color),
      is_active=COALESCE($6,is_active), sensitive=COALESCE($7,sensitive), sort=COALESCE($8,sort), filters=COALESCE($9,filters) WHERE slug=$1 RETURNING *`,
  [req.params.slug, d.name ?? null, d.description ?? null, d.emoji ?? null, d.color ?? null, d.isActive ?? null, d.sensitive ?? null, d.sort ?? null, d.filters ?? null]);
  if (!row) throw notFound();
  await logAction({ actorId: req.user.id, action: 'category_update', reason: row.name, metadata: d, appealable: false });
  res.json({ category: serializeCategory(row) });
}));

// ---------- Communities ----------
r.get('/communities', ah(async (_req, res) => {
  const rows = await many(`SELECT c.*, u.username AS owner, (SELECT count(*)::int FROM reports r WHERE r.community_id=c.id AND r.status='open') AS open_reports
    FROM communities c LEFT JOIN users u ON u.id=c.created_by ORDER BY c.created_at DESC LIMIT 200`);
  res.json({ items: rows.map((c) => ({ id: c.id, slug: c.slug, name: c.name, emoji: c.emoji, status: c.status, isOfficial: c.is_official, memberCount: c.member_count, postCount: c.post_count, owner: c.owner, openReports: c.open_reports, createdAt: c.created_at, chatEnabled: c.chat_enabled })) });
}));

r.post('/communities/:id', ah(async (req, res) => {
  const d = z.object({ status: z.enum(['active', 'removed']).optional(), isOfficial: z.boolean().optional(), chatEnabled: z.boolean().optional(), reason: text(3, 300, 'Reason') }).parse(req.body);
  const c = await one(`UPDATE communities SET status=COALESCE($2,status), is_official=COALESCE($3,is_official), chat_enabled=COALESCE($4,chat_enabled) WHERE id=$1 RETURNING *`,
    [uuid.parse(req.params.id), d.status ?? null, d.isOfficial ?? null, d.chatEnabled ?? null]);
  if (!c) throw notFound();
  await logAction({ actorId: req.user.id, targetUserId: c.created_by, targetType: 'community', targetId: c.id, communityId: c.id, action: d.status === 'removed' ? 'community_remove' : 'community_update', reason: d.reason, metadata: d });
  res.json({ ok: true });
}));

// ---------- Daily prompts ----------
r.get('/prompts', ah(async (_req, res) => {
  res.json({ items: await many(`SELECT * FROM prompts WHERE day >= current_date - 7 ORDER BY day DESC LIMIT 30`) });
}));
r.post('/prompts', requireAdmin, ah(async (req, res) => {
  const d = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), text: text(5, 200, 'Prompt'), categorySlug: z.string().max(40).nullish() }).parse(req.body);
  const row = await one(`INSERT INTO prompts(day, text, category_slug) VALUES ($1,$2,$3) ON CONFLICT (day) DO UPDATE SET text=EXCLUDED.text, category_slug=EXCLUDED.category_slug RETURNING *`, [d.day, d.text, d.categorySlug || null]);
  res.json({ prompt: row });
}));

// Full post content, including who wrote an anonymous post (staff only, logged).
r.get('/content/:type/:id', ah(async (req, res) => {
  const type = z.enum(['post', 'comment', 'chat_message']).parse(req.params.type);
  const id = uuid.parse(req.params.id);
  const table = { post: 'posts', comment: 'comments', chat_message: 'chat_messages' }[type];
  const row = await one(`SELECT * FROM ${table} WHERE id=$1`, [id]);
  if (!row) throw notFound();
  const author = await one(`SELECT * FROM users WHERE id=$1`, [row.author_id]);
  if (row.is_anon) await logAction({ actorId: req.user.id, targetUserId: row.author_id, targetType: type, targetId: id, action: 'view_anon_identity', reason: 'Moderator review', appealable: false });
  res.json({ content: { ...row, search: undefined }, author: author ? { ...publicUser(author), status: author.status, strikes: author.strikes, age: ageFrom(author.birth_date) } : null });
}));

export default r;
