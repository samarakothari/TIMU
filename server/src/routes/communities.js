import { Router } from 'express';
import { z } from 'zod';
import { one, many, query } from '../db/index.js';
import { ah, bad, forbidden, notFound, conflict } from '../lib/errors.js';
import { requireAuth, requireActive, isStaff } from '../lib/auth.js';
import { hit } from '../lib/ratelimit.js';
import { text, color, emoji, uuid } from '../lib/validate.js';
import { publicUser } from '../lib/serialize.js';
import { analyzeText } from '../lib/moderation.js';
import { notify } from '../lib/notify.js';
import { checkBadges } from '../lib/badges.js';
import { removeContent, logAction, afterAutoCheck, resolveTarget } from '../lib/safety.js';
import { emitTo } from '../lib/realtime.js';
import { DEFAULT_COMMUNITY_RULES } from '../lib/content.js';
import { serializeCommunityLite } from './feed.js';

const r = Router();

async function loadCommunity(slug, viewer) {
  const c = await one(`SELECT * FROM communities WHERE lower(slug)=lower($1)`, [slug]);
  if (!c || (c.status !== 'active' && !isStaff(viewer))) throw notFound('Community not found.');
  return c;
}
async function membership(c, viewer) {
  if (!viewer) return null;
  return one(`SELECT role, status, joined_at FROM community_members WHERE community_id=$1 AND user_id=$2`, [c.id, viewer.id]);
}
async function requireMod(c, viewer) {
  if (isStaff(viewer)) return { role: 'staff' };
  const m = await membership(c, viewer);
  if (!m || m.status !== 'active' || !['moderator', 'owner'].includes(m.role)) throw forbidden('Only community moderators can do that.');
  return m;
}

const serialize = (c, m) => ({
  ...serializeCommunityLite(c),
  rules: c.rules,
  chatEnabled: c.chat_enabled,
  status: c.status,
  createdAt: c.created_at,
  membership: m ? { role: m.role, status: m.status, joinedAt: m.joined_at } : null,
});

r.get('/', ah(async (req, res) => {
  const q = z.object({ q: z.string().max(60).optional(), topic: z.string().max(30).optional(), sort: z.enum(['popular', 'new', 'active']).default('popular'), mine: z.coerce.boolean().optional() }).parse(req.query);
  const params = [req.user?.id || null];
  const where = [`c.status='active'`];
  if (q.q) { params.push(`%${q.q.replace(/[%_]/g, '')}%`); where.push(`(c.name ILIKE $${params.length} OR c.description ILIKE $${params.length})`); }
  if (q.topic) { params.push(q.topic); where.push(`c.topic = $${params.length}`); }
  if (q.mine) where.push(`EXISTS (SELECT 1 FROM community_members m WHERE m.community_id=c.id AND m.user_id=$1 AND m.status='active')`);
  const order = q.sort === 'new' ? 'c.created_at DESC' : q.sort === 'active'
    ? `(SELECT count(*) FROM posts p WHERE p.community_id=c.id AND p.created_at > now() - interval '7 days') DESC, c.member_count DESC`
    : 'c.is_official DESC, c.member_count DESC, c.created_at';
  const rows = await many(
    `SELECT c.*, m.role AS m_role, m.status AS m_status, m.joined_at AS m_joined FROM communities c
     LEFT JOIN community_members m ON m.community_id=c.id AND m.user_id=$1::uuid
     WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 100`, params);
  const topics = await many(`SELECT topic, count(*)::int n FROM communities WHERE status='active' GROUP BY topic ORDER BY n DESC`);
  res.json({ items: rows.map((c) => serialize(c, c.m_role ? { role: c.m_role, status: c.m_status, joined_at: c.m_joined } : null)), topics });
}));

const createSchema = z.object({
  name: text(3, 40, 'Name'),
  slug: z.preprocess((v) => String(v || '').toLowerCase().trim(), z.string().regex(/^[a-z0-9-]{3,30}$/, 'Use 3–30 lowercase letters, numbers or dashes.')),
  description: text(10, 300, 'Description'),
  topic: z.preprocess((v) => String(v || 'general').toLowerCase(), z.string().regex(/^[a-z-]{2,20}$/)).default('general'),
  emoji: emoji.default('🌱'),
  color: color.default('#6366f1'),
  rules: z.array(z.object({ title: text(2, 60, 'Rule title'), body: text(0, 300, 'Rule') })).max(10).optional(),
});

r.post('/', requireActive, ah(async (req, res) => {
  hit('community', req.user.id);
  const d = createSchema.parse(req.body);
  const accountAgeDays = (Date.now() - new Date(req.user.created_at)) / 864e5;
  if (accountAgeDays < 1 && req.user.role === 'user') throw forbidden('New accounts can create communities after their first day.');
  const check = analyzeText(`${d.name} ${d.description} ${(d.rules || []).map((x) => `${x.title} ${x.body}`).join(' ')}`, { kind: 'community' });
  if (check.action === 'block') throw bad(check.message);
  if (await one(`SELECT 1 FROM communities WHERE lower(slug)=$1`, [d.slug])) throw conflict('That community URL is taken.');
  const c = await one(
    `INSERT INTO communities(slug, name, description, topic, emoji, color, rules, created_by, member_count) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,1) RETURNING *`,
    [d.slug, d.name, d.description, d.topic, d.emoji, d.color, JSON.stringify(d.rules?.length ? d.rules : DEFAULT_COMMUNITY_RULES), req.user.id],
  );
  await query(`INSERT INTO community_members(community_id, user_id, role) VALUES ($1,$2,'owner')`, [c.id, req.user.id]);
  await afterAutoCheck(check, { targetType: 'community', targetId: c.id, ownerId: req.user.id, communityId: c.id, excerpt: `${d.name} ${d.description}` });
  checkBadges(req.user.id, ['community_builder', 'explorer']);
  res.status(201).json({ community: serialize(c, { role: 'owner', status: 'active', joined_at: new Date() }) });
}));

r.get('/:slug', ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  const m = await membership(c, req.user);
  const [mods, weekly] = await Promise.all([
    many(`SELECT u.*, m.role FROM community_members m JOIN users u ON u.id=m.user_id WHERE m.community_id=$1 AND m.role IN ('owner','moderator') AND m.status='active' AND u.status='active' ORDER BY m.role DESC LIMIT 20`, [c.id]),
    one(`SELECT count(*)::int AS posts FROM posts WHERE community_id=$1 AND status='published' AND created_at > now() - interval '7 days'`, [c.id]),
  ]);
  res.json({ community: { ...serialize(c, m), moderators: mods.map((u) => publicUser(u, { role: u.role })), postsThisWeek: weekly.posts, canModerate: isStaff(req.user) || ['moderator', 'owner'].includes(m?.role) } });
}));

r.patch('/:slug', requireActive, ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  await requireMod(c, req.user);
  const d = createSchema.omit({ slug: true }).partial().extend({ chatEnabled: z.boolean().optional() }).parse(req.body);
  const check = analyzeText(`${d.name || ''} ${d.description || ''} ${(d.rules || []).map((x) => `${x.title} ${x.body}`).join(' ')}`, { kind: 'community' });
  if (check.action === 'block') throw bad(check.message);
  const u = await one(
    `UPDATE communities SET name=COALESCE($2,name), description=COALESCE($3,description), topic=COALESCE($4,topic), emoji=COALESCE($5,emoji),
       color=COALESCE($6,color), rules=COALESCE($7,rules), chat_enabled=COALESCE($8,chat_enabled) WHERE id=$1 RETURNING *`,
    [c.id, d.name ?? null, d.description ?? null, d.topic ?? null, d.emoji ?? null, d.color ?? null, d.rules ? JSON.stringify(d.rules) : null, d.chatEnabled ?? null],
  );
  res.json({ community: serialize(u, await membership(u, req.user)) });
}));

r.post('/:slug/join', requireActive, ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  if (c.status !== 'active') throw forbidden();
  const m = await membership(c, req.user);
  if (m?.status === 'banned') throw forbidden('You’ve been removed from this community.');
  if (!m) {
    await query(`INSERT INTO community_members(community_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [c.id, req.user.id]);
    await query(`UPDATE communities SET member_count=demo_members + (SELECT count(*) FROM community_members WHERE community_id=$1 AND status='active') WHERE id=$1`, [c.id]);
    if (c.created_by) await notify({ userId: c.created_by, type: 'community_join', actorId: req.user.id, communityId: c.id });
    checkBadges(req.user.id, ['explorer']);
  }
  res.json({ membership: await membership(c, req.user) });
}));

r.post('/:slug/leave', requireAuth, ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  const m = await membership(c, req.user);
  if (m?.role === 'owner') {
    const other = await one(`SELECT user_id FROM community_members WHERE community_id=$1 AND role='moderator' AND status='active' ORDER BY joined_at LIMIT 1`, [c.id]);
    if (!other) throw bad('Make someone else a moderator before leaving — owners can’t leave a community without one.');
    await query(`UPDATE community_members SET role='owner' WHERE community_id=$1 AND user_id=$2`, [c.id, other.user_id]);
  }
  if (m && m.status !== 'banned') await query(`DELETE FROM community_members WHERE community_id=$1 AND user_id=$2`, [c.id, req.user.id]);
  await query(`UPDATE communities SET member_count=demo_members + (SELECT count(*) FROM community_members WHERE community_id=$1 AND status='active') WHERE id=$1`, [c.id]);
  res.json({ membership: null });
}));

r.get('/:slug/members', ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  const { cursor, q, status } = z.object({ cursor: z.coerce.number().int().min(0).default(0), q: z.string().max(40).optional(), status: z.enum(['active', 'banned']).default('active') }).parse(req.query);
  if (status === 'banned') await requireMod(c, req.user);
  const params = [c.id, status, cursor];
  let extra = '';
  if (q) { params.push(`%${q.replace(/[%_]/g, '')}%`); extra = `AND (u.username ILIKE $4 OR u.display_name ILIKE $4)`; }
  // Members who keep a private profile are listed only to moderators.
  const canMod = isStaff(req.user) || ['moderator', 'owner'].includes((await membership(c, req.user))?.role);
  const rows = await many(
    `SELECT u.*, m.role, m.joined_at FROM community_members m JOIN users u ON u.id=m.user_id
     WHERE m.community_id=$1 AND m.status=$2 AND u.status IN ('active','suspended') ${canMod ? '' : 'AND (NOT u.is_private OR m.role <> \'member\')'} ${extra}
     ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'moderator' THEN 1 ELSE 2 END, m.joined_at LIMIT 51 OFFSET $3`, params);
  res.json({ items: rows.slice(0, 50).map((u) => publicUser(u, { role: u.role, joinedAt: u.joined_at })), nextCursor: rows.length > 50 ? cursor + 50 : null, total: c.member_count });
}));

r.post('/:slug/members/:userId/role', requireAuth, ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  const { role } = z.object({ role: z.enum(['member', 'moderator']) }).parse(req.body);
  const mine = await membership(c, req.user);
  if (mine?.role !== 'owner' && !isStaff(req.user)) throw forbidden('Only the community owner can change moderators.');
  const uid = uuid.parse(req.params.userId);
  const r2 = await query(`UPDATE community_members SET role=$3 WHERE community_id=$1 AND user_id=$2 AND role <> 'owner' AND status='active'`, [c.id, uid, role]);
  if (!r2.rowCount) throw notFound('Member not found.');
  await logAction({ actorId: req.user.id, targetUserId: uid, communityId: c.id, action: role === 'moderator' ? 'community_mod_add' : 'community_mod_remove', appealable: false });
  if (role === 'moderator') await notify({ userId: uid, type: 'community_role', actorId: req.user.id, communityId: c.id, data: { role } });
  res.json({ ok: true });
}));

r.post('/:slug/members/:userId/ban', requireAuth, ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  await requireMod(c, req.user);
  const { banned, reason } = z.object({ banned: z.boolean(), reason: text(0, 200, 'Reason').default('') }).parse(req.body);
  const uid = uuid.parse(req.params.userId);
  const target = await membership(c, { id: uid });
  if (target?.role === 'owner' || (target?.role === 'moderator' && !isStaff(req.user) && (await membership(c, req.user))?.role !== 'owner')) throw forbidden('You can’t remove this moderator.');
  if (banned) {
    await query(`INSERT INTO community_members(community_id, user_id, status) VALUES ($1,$2,'banned') ON CONFLICT (community_id, user_id) DO UPDATE SET status='banned', role='member'`, [c.id, uid]);
  } else {
    await query(`DELETE FROM community_members WHERE community_id=$1 AND user_id=$2 AND status='banned'`, [c.id, uid]);
  }
  await query(`UPDATE communities SET member_count=demo_members + (SELECT count(*) FROM community_members WHERE community_id=$1 AND status='active') WHERE id=$1`, [c.id]);
  const action = await logAction({ actorId: req.user.id, targetUserId: uid, communityId: c.id, action: banned ? 'community_ban' : 'community_unban', reason });
  if (banned) {
    const { systemMessage } = await import('../lib/notify.js');
    await systemMessage(uid, `You were removed from ${c.name}`, `The moderators of ${c.name} removed you from the community${reason ? ` for: ${reason}` : ''}. You can appeal from Settings → Account standing.`, action.id);
  }
  res.json({ ok: true });
}));

// Moderators remove posts, comments or chat messages in their community.
r.post('/:slug/remove', requireAuth, ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  await requireMod(c, req.user);
  const { type, id, reason } = z.object({ type: z.enum(['post', 'comment', 'chat_message']), id: uuid, reason: text(3, 200, 'Reason') }).parse(req.body);
  const t = await resolveTarget(type, id);
  if (!t || t.community_id !== c.id) throw notFound('That content isn’t in this community.');
  await removeContent({ type, id, actorId: req.user.id, reason, communityId: c.id });
  await query(`UPDATE reports SET status='actioned', resolved_by=$3, resolved_at=now(), resolution='removed by community moderator' WHERE target_type=$1 AND target_id=$2 AND status='open'`, [type, id, req.user.id]);
  res.json({ ok: true });
}));

r.get('/:slug/reports', requireAuth, ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  await requireMod(c, req.user);
  const rows = await many(
    `SELECT r.target_type, r.target_id, array_agg(DISTINCT r.reason) AS reasons, count(*)::int AS reports, max(r.priority) AS priority, min(r.created_at) AS first_at
     FROM reports r WHERE r.community_id=$1 AND r.status='open' AND r.target_type IN ('post','comment','chat_message')
     GROUP BY r.target_type, r.target_id ORDER BY priority DESC, first_at LIMIT 50`, [c.id]);
  const items = [];
  for (const row of rows) {
    const t = await resolveTarget(row.target_type, row.target_id);
    if (!t) continue;
    items.push({ type: row.target_type, id: row.target_id, reasons: row.reasons, reports: row.reports, priority: row.priority, excerpt: (t.excerpt || '').slice(0, 300), status: t.status, postId: t.post_id || (row.target_type === 'post' ? row.target_id : null), firstAt: row.first_at });
  }
  res.json({ items });
}));

r.post('/:slug/reports/dismiss', requireAuth, ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  await requireMod(c, req.user);
  const { type, id } = z.object({ type: z.enum(['post', 'comment', 'chat_message']), id: uuid }).parse(req.body);
  await query(`UPDATE reports SET status='dismissed', resolved_by=$4, resolved_at=now(), resolution='dismissed by community moderator' WHERE community_id=$1 AND target_type=$2 AND target_id=$3 AND status='open' AND priority < 3`, [c.id, type, id, req.user.id]);
  // High-priority safety reports always stay with the TIMU safety team.
  res.json({ ok: true });
}));

r.get('/:slug/modlog', requireAuth, ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  await requireMod(c, req.user);
  const rows = await many(
    `SELECT a.*, actor.username AS actor_username FROM moderation_actions a LEFT JOIN users actor ON actor.id=a.actor_id
     WHERE a.community_id=$1 ORDER BY a.created_at DESC LIMIT 100`, [c.id]);
  res.json({ items: rows.map((a) => ({ id: a.id, action: a.action, reason: a.reason, targetType: a.target_type, actor: a.actor_username || 'TIMU', createdAt: a.created_at, excerpt: a.metadata?.excerpt })) });
}));

// ---------------- Community chat (group chat, text only, moderated) ----------------
async function requireChatMember(c, viewer) {
  if (!c.chat_enabled) throw forbidden('Chat is turned off in this community.');
  const m = await membership(c, viewer);
  if (!m || m.status !== 'active') throw forbidden('Join the community to see its chat.');
  return m;
}

async function hydrateChat(rows) {
  const ids = [...new Set(rows.map((r) => r.author_id))];
  const authors = ids.length ? await many(`SELECT * FROM users WHERE id = ANY($1::uuid[])`, [ids]) : [];
  const am = new Map(authors.map((a) => [a.id, a]));
  return rows.map((m) => ({ id: m.id, communityId: m.community_id, author: publicUser(am.get(m.author_id)), body: m.status === 'published' ? m.body : null, status: m.status, createdAt: m.created_at }));
}

r.get('/:slug/chat', requireAuth, ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  await requireChatMember(c, req.user);
  const { before } = z.object({ before: z.string().datetime().optional() }).parse(req.query);
  const rows = await many(
    `SELECT m.* FROM chat_messages m WHERE m.community_id=$1 AND m.status <> 'deleted' ${before ? 'AND m.created_at < $3' : ''}
       AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=$2 AND b.blocked_id=m.author_id) OR (b.blocker_id=m.author_id AND b.blocked_id=$2 AND b.scope='full'))
       AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id=m.author_id AND u.status IN ('banned','deleted'))
     ORDER BY m.created_at DESC LIMIT 50`, before ? [c.id, req.user.id, before] : [c.id, req.user.id]);
  await query(`INSERT INTO chat_reads(user_id, community_id, last_read_at) VALUES ($1,$2,now()) ON CONFLICT (user_id, community_id) DO UPDATE SET last_read_at=now()`, [req.user.id, c.id]);
  res.json({ items: (await hydrateChat(rows)).reverse(), hasMore: rows.length === 50 });
}));

r.post('/:slug/chat', requireActive, ah(async (req, res) => {
  hit('chat', req.user.id);
  const c = await loadCommunity(req.params.slug, req.user);
  await requireChatMember(c, req.user);
  const { body } = z.object({ body: text(1, 500, 'Message') }).parse(req.body);
  const recent = await many(`SELECT body FROM chat_messages WHERE author_id=$1 AND created_at > now() - interval '2 minutes'`, [req.user.id]);
  const mod = analyzeText(body, { kind: 'chat', recentBodies: recent.map((x) => x.body), accountAgeHours: (Date.now() - new Date(req.user.created_at)) / 36e5 });
  if (mod.action === 'block' || mod.action === 'hold') throw bad(mod.message || 'That message can’t be sent. Please keep chats kind and safe.', { code: 'moderation_blocked' });
  const row = await one(`INSERT INTO chat_messages(community_id, author_id, body) VALUES ($1,$2,$3) RETURNING *`, [c.id, req.user.id, body]);
  await afterAutoCheck(mod, { targetType: 'chat_message', targetId: row.id, ownerId: req.user.id, communityId: c.id, excerpt: body });
  await query(`INSERT INTO chat_reads(user_id, community_id, last_read_at) VALUES ($1,$2,now()) ON CONFLICT (user_id, community_id) DO UPDATE SET last_read_at=now()`, [req.user.id, c.id]);
  const [msg] = await hydrateChat([row]);
  emitTo(`chat:${c.id}`, 'chat:message', msg);
  // Mentions inside a chat notify members who allow mentions.
  const names = [...new Set([...body.matchAll(/@([a-z0-9_.]{3,20})/gi)].map((m) => m[1].toLowerCase()))].slice(0, 5);
  if (names.length) {
    const ms = await many(`SELECT u.id, u.allow_mentions FROM users u JOIN community_members m ON m.user_id=u.id AND m.community_id=$1 AND m.status='active' WHERE lower(u.username) = ANY($2::text[])`, [c.id, names]);
    for (const u of ms) if (u.allow_mentions !== 'none') await notify({ userId: u.id, type: 'chat_mention', actorId: req.user.id, communityId: c.id, data: { excerpt: body.slice(0, 120) } });
  }
  res.status(201).json({ message: msg });
}));

r.post('/:slug/chat/read', requireAuth, ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  await requireChatMember(c, req.user);
  await query(`INSERT INTO chat_reads(user_id, community_id, last_read_at) VALUES ($1,$2,now()) ON CONFLICT (user_id, community_id) DO UPDATE SET last_read_at=now()`, [req.user.id, c.id]);
  res.json({ ok: true });
}));

r.delete('/:slug/chat/:id', requireAuth, ah(async (req, res) => {
  const c = await loadCommunity(req.params.slug, req.user);
  const m = await one(`SELECT * FROM chat_messages WHERE id=$1 AND community_id=$2`, [uuid.parse(req.params.id), c.id]);
  if (!m) throw notFound();
  if (m.author_id !== req.user.id) throw forbidden();
  await query(`UPDATE chat_messages SET status='deleted' WHERE id=$1`, [m.id]);
  emitTo(`chat:${c.id}`, 'chat:removed', { id: m.id });
  res.json({ ok: true });
}));

export default r;

