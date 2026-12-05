import { Router } from 'express';
import { z } from 'zod';
import { one, many, query } from '../db/index.js';
import { ah, bad, forbidden, notFound } from '../lib/errors.js';
import { requireAuth, requireActive, isStaff } from '../lib/auth.js';
import { hit } from '../lib/ratelimit.js';
import { text, username as usernameSchema, color, emoji, tag, uuid } from '../lib/validate.js';
import { publicUser, selfUser, hydratePosts } from '../lib/serialize.js';
import { hiddenAuthorFilter, livePostFilter } from '../lib/visibility.js';
import { analyzeText } from '../lib/moderation.js';
import { notify } from '../lib/notify.js';
import { BADGES, NOTIF_DEFAULTS } from '../lib/content.js';
import { award } from '../lib/badges.js';
import { seal, unseal } from '../lib/anon.js';
import { computeStreak } from '../lib/streak.js';

export const users = Router();
export const me = Router();

async function relation(viewer, target) {
  if (!viewer) return { following: false, requested: false, followsYou: false, blocked: false, muted: false, blockedYou: false };
  const [f, fb, b, bb, m] = await Promise.all([
    one(`SELECT status FROM follows WHERE follower_id=$1 AND followee_id=$2`, [viewer.id, target.id]),
    one(`SELECT 1 FROM follows WHERE follower_id=$2 AND followee_id=$1 AND status='active'`, [viewer.id, target.id]),
    one(`SELECT 1 FROM blocks WHERE blocker_id=$1 AND blocked_id=$2 AND scope='full'`, [viewer.id, target.id]),
    one(`SELECT 1 FROM blocks WHERE blocker_id=$2 AND blocked_id=$1 AND scope='full'`, [viewer.id, target.id]),
    one(`SELECT 1 FROM mutes WHERE muter_id=$1 AND muted_id=$2 AND scope='full'`, [viewer.id, target.id]),
  ]);
  return { following: f?.status === 'active', requested: f?.status === 'pending', followsYou: !!fb, blocked: !!b, blockedYou: !!bb, muted: !!m };
}

async function loadTarget(username) {
  const u = await one(`SELECT * FROM users WHERE lower(username)=lower($1)`, [String(username).replace(/^@/, '')]);
  if (!u || u.status === 'deleted' || u.status === 'banned') throw notFound('This account doesn’t exist.');
  return u;
}

const canSeeProfile = (viewer, target, rel) => !target.is_private || viewer?.id === target.id || rel.following || isStaff(viewer);

users.get('/:username', ah(async (req, res) => {
  const u = await loadTarget(req.params.username);
  const rel = await relation(req.user, u);
  if (rel.blockedYou) throw notFound('This account doesn’t exist.');
  const visible = canSeeProfile(req.user, u, rel);
  const isSelf = req.user?.id === u.id;
  const [counts, badges, communities] = await Promise.all([
    one(`SELECT (SELECT count(*)::int FROM follows WHERE followee_id=$1 AND status='active') AS followers,
                (SELECT count(*)::int FROM follows WHERE follower_id=$1 AND status='active') AS following,
                (SELECT count(*)::int FROM posts WHERE author_id=$1 AND status='published' AND NOT is_anon) AS posts`, [u.id]),
    many(`SELECT badge, awarded_at FROM user_badges WHERE user_id=$1 ORDER BY awarded_at`, [u.id]),
    visible ? many(`SELECT c.slug, c.name, c.emoji, c.color, m.role FROM community_members m JOIN communities c ON c.id=m.community_id WHERE m.user_id=$1 AND m.status='active' AND c.status='active' ORDER BY m.role DESC, c.name LIMIT 12`, [u.id]) : [],
  ]);
  const showCounts = !u.hide_counts || isSelf;
  res.json({
    profile: {
      ...publicUser(u),
      bio: visible ? u.bio : '',
      pronouns: visible ? u.pronouns : '',
      interests: visible ? u.interests : [],
      isPrivate: u.is_private,
      locked: !visible,
      joinedAt: u.created_at,
      counts: { posts: counts.posts, followers: showCounts ? counts.followers : null, following: showCounts ? counts.following : null },
      badges: badges.map((b) => ({ key: b.badge, ...BADGES[b.badge], awardedAt: b.awarded_at })),
      communities,
      isSelf,
      relation: rel,
      suspended: u.status === 'suspended' ? true : undefined,
    },
  });
}));

users.get('/:username/posts', ah(async (req, res) => {
  const u = await loadTarget(req.params.username);
  const rel = await relation(req.user, u);
  if (rel.blockedYou || !canSeeProfile(req.user, u, rel)) return res.json({ items: [], nextCursor: null, locked: true });
  const { cursor, tab } = z.object({ cursor: z.coerce.number().int().min(0).default(0), tab: z.enum(['posts', 'polls', 'media']).default('posts') }).parse(req.query);
  // Anonymous posts never appear on a profile — not even to the owner's visitors.
  const extra = tab === 'polls' ? `AND p.type='poll'` : tab === 'media' ? `AND jsonb_array_length(p.images) > 0` : '';
  const rows = await many(
    `SELECT p.* FROM posts p WHERE p.author_id=$2 AND NOT p.is_anon AND ${livePostFilter('p')} AND ${hiddenAuthorFilter('p', '$1')} ${extra}
     ORDER BY p.created_at DESC LIMIT 13 OFFSET $3`,
    [req.user?.id || null, u.id, cursor],
  );
  res.json({ items: await hydratePosts(rows.slice(0, 12), req.user, { preview: true }), nextCursor: rows.length > 12 ? cursor + 12 : null });
}));

async function listFollows(req, res, which) {
  const u = await loadTarget(req.params.username);
  const rel = await relation(req.user, u);
  if (rel.blockedYou || !canSeeProfile(req.user, u, rel) || (u.hide_counts && req.user?.id !== u.id)) return res.json({ items: [], locked: true });
  const col = which === 'followers' ? 'follower_id' : 'followee_id';
  const other = which === 'followers' ? 'followee_id' : 'follower_id';
  const rows = await many(
    `SELECT u.* FROM follows f JOIN users u ON u.id = f.${col} WHERE f.${other}=$1 AND f.status='active' AND u.status IN ('active','suspended') ORDER BY f.created_at DESC LIMIT 100`,
    [u.id],
  );
  res.json({ items: rows.map((x) => publicUser(x)) });
}
users.get('/:username/followers', ah((req, res) => listFollows(req, res, 'followers')));
users.get('/:username/following', ah((req, res) => listFollows(req, res, 'following')));

users.post('/:username/follow', requireActive, ah(async (req, res) => {
  hit('follow', req.user.id);
  const u = await loadTarget(req.params.username);
  if (u.id === req.user.id) throw bad('You can’t follow yourself.');
  const rel = await relation(req.user, u);
  if (rel.blocked || rel.blockedYou) throw forbidden('You can’t follow this account.');
  if (rel.following || rel.requested) return res.json({ relation: rel });
  // Private accounts approve followers. Adults following a minor always need approval.
  const meMinor = req.user.birth_date && (Date.now() - new Date(req.user.birth_date)) / 31557600000 < 18;
  const themMinor = (Date.now() - new Date(u.birth_date)) / 31557600000 < 18;
  const needsApproval = u.is_private || (themMinor && !meMinor);
  await query(`INSERT INTO follows(follower_id, followee_id, status) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [req.user.id, u.id, needsApproval ? 'pending' : 'active']);
  await notify({ userId: u.id, type: needsApproval ? 'follow_request' : 'follow', actorId: req.user.id });
  res.json({ relation: await relation(req.user, u) });
}));

users.delete('/:username/follow', requireAuth, ah(async (req, res) => {
  const u = await loadTarget(req.params.username);
  await query(`DELETE FROM follows WHERE follower_id=$1 AND followee_id=$2`, [req.user.id, u.id]);
  res.json({ relation: await relation(req.user, u) });
}));

// Remove someone from your followers.
users.delete('/:username/follower', requireAuth, ah(async (req, res) => {
  const u = await loadTarget(req.params.username);
  await query(`DELETE FROM follows WHERE follower_id=$2 AND followee_id=$1`, [req.user.id, u.id]);
  res.json({ ok: true });
}));

users.post('/:username/block', requireAuth, ah(async (req, res) => {
  const u = await loadTarget(req.params.username);
  if (u.id === req.user.id) throw bad('You can’t block yourself.');
  await query(`INSERT INTO blocks(blocker_id, blocked_id, scope) VALUES ($1,$2,'full') ON CONFLICT (blocker_id, blocked_id) DO UPDATE SET scope='full', label=NULL`, [req.user.id, u.id]);
  await query(`DELETE FROM follows WHERE (follower_id=$1 AND followee_id=$2) OR (follower_id=$2 AND followee_id=$1)`, [req.user.id, u.id]);
  res.json({ relation: await relation(req.user, u) });
}));
users.delete('/:username/block', requireAuth, ah(async (req, res) => {
  const u = await loadTarget(req.params.username);
  await query(`DELETE FROM blocks WHERE blocker_id=$1 AND blocked_id=$2`, [req.user.id, u.id]);
  res.json({ relation: await relation(req.user, u) });
}));
users.post('/:username/mute', requireAuth, ah(async (req, res) => {
  const u = await loadTarget(req.params.username);
  if (u.id === req.user.id) throw bad('You can’t mute yourself.');
  await query(`INSERT INTO mutes(muter_id, muted_id, scope) VALUES ($1,$2,'full') ON CONFLICT (muter_id, muted_id) DO UPDATE SET scope='full', label=NULL`, [req.user.id, u.id]);
  res.json({ relation: await relation(req.user, u) });
}));
users.delete('/:username/mute', requireAuth, ah(async (req, res) => {
  const u = await loadTarget(req.params.username);
  await query(`DELETE FROM mutes WHERE muter_id=$1 AND muted_id=$2`, [req.user.id, u.id]);
  res.json({ relation: await relation(req.user, u) });
}));

// ---------------- /me ----------------
me.use(requireAuth);

const profileSchema = z.object({
  displayName: text(1, 40, 'Display name').optional(),
  username: usernameSchema.optional(),
  bio: text(0, 200, 'Bio').optional(),
  pronouns: text(0, 30, 'Pronouns').optional(),
  avatarEmoji: emoji.optional(),
  avatarColor: color.optional(),
  avatarUrl: z.string().max(500).nullable().optional(),
  interests: z.array(tag).max(10).optional(),
});

me.patch('/profile', requireActive, ah(async (req, res) => {
  const d = profileSchema.parse(req.body);
  const check = analyzeText(`${d.displayName || ''} ${d.username || ''} ${d.bio || ''} ${d.pronouns || ''}`, { kind: 'profile' });
  if (check.action === 'block' || check.action === 'hold') throw bad(check.message || 'Please keep your profile friendly and free of contact details.');
  if (d.username && d.username !== req.user.username.toLowerCase()) {
    if (await one(`SELECT 1 FROM users WHERE lower(username)=$1 AND id<>$2`, [d.username, req.user.id])) throw bad('That username is taken.', { field: 'username' });
  }
  if (d.avatarUrl) {
    const owned = await one(`SELECT 1 FROM uploads WHERE user_id=$1 AND url=$2`, [req.user.id, d.avatarUrl]);
    if (!owned) throw bad('Upload the photo again.');
  }
  const u = await one(
    `UPDATE users SET display_name=COALESCE($2, display_name), username=COALESCE($3, username), bio=COALESCE($4, bio), pronouns=COALESCE($5, pronouns),
       avatar_emoji=COALESCE($6, avatar_emoji), avatar_color=COALESCE($7, avatar_color),
       avatar_url = CASE WHEN $8::boolean THEN $9 ELSE avatar_url END, interests=COALESCE($10, interests)
     WHERE id=$1 RETURNING *`,
    [req.user.id, d.displayName ?? null, d.username ?? null, d.bio ?? null, d.pronouns ?? null, d.avatarEmoji ?? null, d.avatarColor ?? null,
      d.avatarUrl !== undefined, d.avatarUrl ?? null, d.interests ?? null],
  );
  res.json({ user: selfUser(u) });
}));

const settingsSchema = z.object({
  isPrivate: z.boolean().optional(),
  discoverable: z.boolean().optional(),
  hideCounts: z.boolean().optional(),
  allowMentions: z.enum(['everyone', 'following', 'none']).optional(),
  sensitiveBlur: z.boolean().optional(),
  mutedWords: z.array(text(1, 40, 'Muted word')).max(50).optional(),
  notifPrefs: z.object(Object.fromEntries(Object.keys(NOTIF_DEFAULTS).map((k) => [k, z.boolean().optional()]))).optional(),
  onboarded: z.boolean().optional(),
  streakEnabled: z.boolean().optional(),
});

me.patch('/settings', ah(async (req, res) => {
  const d = settingsSchema.parse(req.body);
  const prefs = d.notifPrefs ? { ...NOTIF_DEFAULTS, ...req.user.notif_prefs, ...d.notifPrefs } : null;
  const u = await one(
    `UPDATE users SET is_private=COALESCE($2,is_private), discoverable=COALESCE($3,discoverable), hide_counts=COALESCE($4,hide_counts),
       allow_mentions=COALESCE($5,allow_mentions), sensitive_blur=COALESCE($6,sensitive_blur), muted_words=COALESCE($7,muted_words),
       notif_prefs=COALESCE($8,notif_prefs), onboarded=COALESCE($9,onboarded), streak_enabled=COALESCE($10,streak_enabled) WHERE id=$1 RETURNING *`,
    [req.user.id, d.isPrivate ?? null, d.discoverable ?? null, d.hideCounts ?? null, d.allowMentions ?? null, d.sensitiveBlur ?? null,
      d.mutedWords ?? null, prefs ? JSON.stringify(prefs) : null, d.onboarded ?? null, d.streakEnabled ?? null],
  );
  // Going public approves pending follow requests.
  if (d.isPrivate === false) await query(`UPDATE follows SET status='active' WHERE followee_id=$1 AND status='pending'`, [req.user.id]);
  res.json({ user: selfUser(u) });
}));

me.post('/onboarding', ah(async (req, res) => {
  const d = z.object({ categories: z.array(z.string().max(40)).max(12).default([]), communities: z.array(z.string().max(40)).max(8).default([]), interests: z.array(tag).max(10).default([]) }).parse(req.body);
  for (const slug of d.categories) await query(`INSERT INTO category_follows(user_id, category_slug) SELECT $1, slug FROM categories WHERE slug=$2 AND is_active ON CONFLICT DO NOTHING`, [req.user.id, slug]);
  for (const slug of d.communities) {
    const c = await one(`SELECT id FROM communities WHERE lower(slug)=lower($1) AND status='active'`, [slug]);
    if (!c) continue;
    const ins = await query(`INSERT INTO community_members(community_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [c.id, req.user.id]);
    if (ins.rowCount) await query(`UPDATE communities SET member_count = member_count + 1 WHERE id=$1`, [c.id]);
  }
  const u = await one(`UPDATE users SET onboarded=true, interests=$2 WHERE id=$1 RETURNING *`, [req.user.id, d.interests]);
  res.json({ user: selfUser(u) });
}));

me.get('/bookmarks', ah(async (req, res) => {
  const { cursor } = z.object({ cursor: z.coerce.number().int().min(0).default(0) }).parse(req.query);
  const rows = await many(
    `SELECT p.* FROM bookmarks b JOIN posts p ON p.id=b.post_id WHERE b.user_id=$1 AND ${livePostFilter('p')} AND ${hiddenAuthorFilter('p', '$1')}
     ORDER BY b.created_at DESC LIMIT 13 OFFSET $2`, [req.user.id, cursor]);
  res.json({ items: await hydratePosts(rows.slice(0, 12), req.user, { preview: true }), nextCursor: rows.length > 12 ? cursor + 12 : null });
}));

me.get('/drafts', ah(async (req, res) => {
  const rows = await many(`SELECT * FROM posts WHERE author_id=$1 AND status='draft' ORDER BY updated_at DESC LIMIT 50`, [req.user.id]);
  res.json({ items: await hydratePosts(rows, req.user) });
}));

// Your own posts including anonymous, pending and removed ones (only ever shown to you).
me.get('/posts', ah(async (req, res) => {
  const { cursor } = z.object({ cursor: z.coerce.number().int().min(0).default(0) }).parse(req.query);
  const rows = await many(`SELECT * FROM posts WHERE author_id=$1 AND status IN ('published','pending','removed') ORDER BY created_at DESC LIMIT 13 OFFSET $2`, [req.user.id, cursor]);
  res.json({ items: await hydratePosts(rows.slice(0, 12), req.user, { preview: true }), nextCursor: rows.length > 12 ? cursor + 12 : null });
}));

me.get('/follow-requests', ah(async (req, res) => {
  const rows = await many(`SELECT u.* FROM follows f JOIN users u ON u.id=f.follower_id WHERE f.followee_id=$1 AND f.status='pending' ORDER BY f.created_at DESC`, [req.user.id]);
  res.json({ items: rows.map((u) => publicUser(u)) });
}));

me.post('/follow-requests/:userId', ah(async (req, res) => {
  const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
  const uid = uuid.parse(req.params.userId);
  if (accept) {
    const r2 = await query(`UPDATE follows SET status='active' WHERE follower_id=$1 AND followee_id=$2 AND status='pending'`, [uid, req.user.id]);
    if (r2.rowCount) await notify({ userId: uid, type: 'follow_accept', actorId: req.user.id });
  } else {
    await query(`DELETE FROM follows WHERE follower_id=$1 AND followee_id=$2 AND status='pending'`, [uid, req.user.id]);
  }
  res.json({ ok: true });
}));

me.get('/blocks', ah(async (req, res) => {
  const [blocks, mutes] = await Promise.all([
    many(`SELECT b.scope, b.label, b.created_at, u.id, u.username, u.display_name, u.avatar_emoji, u.avatar_color, u.avatar_url, u.status, u.role, u.is_demo FROM blocks b JOIN users u ON u.id=b.blocked_id WHERE b.blocker_id=$1 ORDER BY b.created_at DESC`, [req.user.id]),
    many(`SELECT m.scope, m.label, m.created_at, u.id, u.username, u.display_name, u.avatar_emoji, u.avatar_color, u.avatar_url, u.status, u.role, u.is_demo FROM mutes m JOIN users u ON u.id=m.muted_id WHERE m.muter_id=$1 ORDER BY m.created_at DESC`, [req.user.id]),
  ]);
  // Entries created from anonymous posts are identified only by an opaque handle and their label.
  const shape = (x, kind) => (x.scope === 'anon'
    ? { kind, anon: true, label: x.label, handle: seal(`${kind}:${x.id}`), createdAt: x.created_at }
    : { kind, anon: false, user: publicUser(x), createdAt: x.created_at });
  res.json({ blocks: blocks.map((b) => shape(b, 'block')), mutes: mutes.map((m) => shape(m, 'mute')) });
}));

me.delete('/blocks/anon/:handle', ah(async (req, res) => {
  const decoded = unseal(req.params.handle);
  if (!decoded) throw bad('Invalid handle.');
  const [kind, id] = decoded.split(':');
  if (!uuid.safeParse(id).success) throw bad('Invalid handle.');
  if (kind === 'block') await query(`DELETE FROM blocks WHERE blocker_id=$1 AND blocked_id=$2 AND scope='anon'`, [req.user.id, id]);
  else if (kind === 'mute') await query(`DELETE FROM mutes WHERE muter_id=$1 AND muted_id=$2 AND scope='anon'`, [req.user.id, id]);
  res.json({ ok: true });
}));

// Your streak — private to you, never shown on your profile or ranked against anyone.
me.get('/streak', ah(async (req, res) => {
  const s = await computeStreak(req.user.id);
  const best = Math.max(req.user.best_streak || 0, s.current);
  res.json({ enabled: req.user.streak_enabled !== false, ...s, best });
}));

me.get('/badges', ah(async (req, res) => {
  const rows = await many(`SELECT badge, awarded_at FROM user_badges WHERE user_id=$1`, [req.user.id]);
  const have = new Map(rows.map((r) => [r.badge, r.awarded_at]));
  const stats = await one(
    `SELECT (SELECT count(*)::int FROM posts WHERE author_id=$1 AND status='published') AS posts,
            (SELECT count(*)::int FROM comments WHERE author_id=$1 AND status='published') AS comments,
            (SELECT count(*)::int FROM comment_reactions cr JOIN comments c ON c.id=cr.comment_id WHERE c.author_id=$1 AND cr.kind='helpful' AND cr.user_id<>$1) AS helpful,
            (SELECT count(*)::int FROM community_members WHERE user_id=$1 AND status='active') AS communities,
            (SELECT count(DISTINCT prompt_id)::int FROM posts WHERE author_id=$1 AND prompt_id IS NOT NULL AND status='published') AS prompts`,
    [req.user.id],
  );
  res.json({ badges: Object.entries(BADGES).map(([key, b]) => ({ key, ...b, earned: have.has(key), awardedAt: have.get(key) || null })), stats });
}));

// Data export (privacy): everything we hold about you that is yours to see.
me.get('/export', ah(async (req, res) => {
  const uid = req.user.id;
  const [posts, commentsRows, reactions, follows, communities] = await Promise.all([
    many(`SELECT id, title, body, tags, is_anon, category_slug, status, created_at FROM posts WHERE author_id=$1 AND status <> 'deleted'`, [uid]),
    many(`SELECT id, post_id, body, is_anon, status, created_at FROM comments WHERE author_id=$1 AND status <> 'deleted'`, [uid]),
    many(`SELECT post_id, kind, created_at FROM post_reactions WHERE user_id=$1`, [uid]),
    many(`SELECT u.username, f.status, f.created_at FROM follows f JOIN users u ON u.id=f.followee_id WHERE f.follower_id=$1`, [uid]),
    many(`SELECT c.name, m.role, m.joined_at FROM community_members m JOIN communities c ON c.id=m.community_id WHERE m.user_id=$1`, [uid]),
  ]);
  res.set('Content-Disposition', 'attachment; filename="timu-data.json"');
  res.json({ account: selfUser(req.user), posts, comments: commentsRows, reactions, following: follows, communities, exportedAt: new Date() });
}));

export { award };
