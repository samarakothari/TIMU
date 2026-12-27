import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { one, query, many } from '../db/index.js';
import { ah, bad, conflict, unauthorized, forbidden } from '../lib/errors.js';
import { hashPassword, verifyPassword, createSession, destroySession, requireAuth, ageFrom, newResetToken, hashToken } from '../lib/auth.js';
import { hit } from '../lib/ratelimit.js';
import { email, password, username, text } from '../lib/validate.js';
import { selfUser } from '../lib/serialize.js';
import { analyzeText } from '../lib/moderation.js';
import { sendMail } from '../lib/mail.js';
import { award, checkBadges } from '../lib/badges.js';
import { kickUser } from '../lib/realtime.js';

const r = Router();
const AVATAR_COLORS = ['#fb7185', '#f472b6', '#d946ef', '#a855f7', '#6366f1', '#3b82f6', '#14b8a6', '#22c55e', '#f59e0b', '#f97316'];
const AVATAR_EMOJIS = ['✨', '🌸', '🌙', '🔥', '🌈', '🎧', '🍓', '🦋', '⚡', '🌊', '🍀', '🎨'];

const signupSchema = z.object({
  email,
  password,
  username,
  displayName: text(1, 40, 'Display name'),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter your date of birth.'),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Please accept the Community Guidelines and Terms to continue.' }) }),
  invitedBy: z.string().max(40).optional().catch(undefined), // a username from an invite link; never a reason to refuse sign-up
});

r.post('/signup', ah(async (req, res) => {
  hit('signup', req.ip);
  const data = signupSchema.parse(req.body);
  const bd = new Date(data.birthDate + 'T00:00:00Z');
  if (Number.isNaN(bd.getTime()) || bd > new Date()) throw bad('Enter a valid date of birth.', { field: 'birthDate' });
  const age = ageFrom(bd);
  if (age < config.minAge) throw bad(`You need to be at least ${config.minAge} to join TIMU.`, { field: 'birthDate' });
  if (age > config.maxAge) throw bad(`TIMU is built for people aged ${config.minAge}–${config.maxAge}.`, { field: 'birthDate' });
  const nameCheck = analyzeText(`${data.username} ${data.displayName}`, { kind: 'profile' });
  if (nameCheck.action === 'block') throw bad('Please choose a different name.', { field: 'username' });

  if (await one('SELECT 1 FROM users WHERE lower(email)=$1', [data.email])) throw conflict('That email is already registered. Try logging in.');
  if (await one('SELECT 1 FROM users WHERE lower(username)=$1', [data.username])) throw conflict('That username is taken.');

  const minor = age < 18;
  const isAdmin = config.adminEmails.includes(data.email);
  const user = await one(
    `INSERT INTO users(email, password_hash, username, display_name, birth_date, avatar_emoji, avatar_color,
       is_private, discoverable, hide_counts, allow_mentions, role)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
    [data.email, await hashPassword(data.password), data.username, data.displayName, data.birthDate,
      AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)], AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      // Age-appropriate defaults: under-18s start private, unlisted from suggestions, with counts hidden and mentions limited.
      minor, !minor, minor, minor ? 'following' : 'everyone', isAdmin ? 'admin' : 'user'],
  );
  await createSession(res, user.id, req.get('user-agent'));
  await award(user.id, 'welcome');
  if (data.invitedBy) {
    const host = await one(`UPDATE users SET invited_by=(SELECT id FROM users WHERE lower(username)=$2 AND status='active' AND NOT is_demo AND NOT is_editorial AND id<>$1) WHERE id=$1 RETURNING invited_by AS id`, [user.id, data.invitedBy.trim().toLowerCase()]);
    if (host.id) checkBadges(host.id, ['first_invite', 'invite_5']);
  }
  res.status(201).json({ user: selfUser(user) });
}));

r.post('/login', ah(async (req, res) => {
  hit('login', req.ip);
  const { identifier, password: pw } = z.object({ identifier: z.string().min(1).max(254), password: z.string().min(1).max(200) }).parse(req.body);
  const id = identifier.trim().toLowerCase().replace(/^@/, '');
  const user = await one('SELECT * FROM users WHERE lower(email)=$1 OR lower(username)=$1', [id]);
  const ok = user && (await verifyPassword(pw, user.password_hash));
  if (!ok || user.status === 'deleted') throw unauthorized('That email/username and password don’t match.');
  if (user.status === 'banned') throw forbidden('This account has been banned for breaking the Community Guidelines. If you believe this is a mistake, use the Contact support form at /support.');
  await createSession(res, user.id, req.get('user-agent'));
  res.json({ user: selfUser(user) });
}));

r.post('/logout', ah(async (req, res) => {
  await destroySession(req, res);
  res.json({ ok: true });
}));

r.get('/me', ah(async (req, res) => {
  if (!req.user) return res.json({ user: null });
  const counts = await one(
    `SELECT (SELECT count(*)::int FROM notifications WHERE user_id=$1 AND read_at IS NULL) AS notifications,
            (SELECT count(*)::int FROM system_messages WHERE user_id=$1 AND read_at IS NULL) AS system,
            (SELECT count(*)::int FROM follows WHERE followee_id=$1 AND status='pending') AS follow_requests`,
    [req.user.id],
  );
  res.json({ user: selfUser(req.user), counts });
}));

r.post('/password', requireAuth, ah(async (req, res) => {
  const { current, next } = z.object({ current: z.string().min(1), next: password }).parse(req.body);
  if (!(await verifyPassword(current, req.user.password_hash))) throw bad('Your current password is incorrect.', { field: 'current' });
  await query('UPDATE users SET password_hash=$2 WHERE id=$1', [req.user.id, await hashPassword(next)]);
  // Sign out other devices.
  await query('DELETE FROM sessions WHERE user_id=$1 AND id <> $2', [req.user.id, req.user.session_id]);
  res.json({ ok: true });
}));

r.post('/forgot', ah(async (req, res) => {
  hit('reset', req.ip);
  const { email: em } = z.object({ email }).parse(req.body);
  const user = await one(`SELECT id, email FROM users WHERE lower(email)=$1 AND status <> 'deleted'`, [em]);
  if (user) {
    const { token, id } = newResetToken();
    await query(`INSERT INTO password_resets(id, user_id, expires_at) VALUES ($1,$2, now() + interval '1 hour')`, [id, user.id]);
    await sendMail({ to: user.email, subject: 'Reset your TIMU password', text: `Someone asked to reset your TIMU password. If it was you, open this link within an hour:\n\n${config.clientUrl}/reset-password?token=${token}\n\nIf it wasn't you, ignore this email.` });
  }
  // Same response either way so emails can't be enumerated.
  res.json({ ok: true });
}));

r.post('/reset', ah(async (req, res) => {
  hit('reset', req.ip);
  const { token, password: pw } = z.object({ token: z.string().min(10).max(200), password }).parse(req.body);
  const row = await one(`SELECT * FROM password_resets WHERE id=$1 AND used_at IS NULL AND expires_at > now()`, [hashToken(token)]);
  if (!row) throw bad('This reset link is invalid or has expired.');
  await query('UPDATE users SET password_hash=$2 WHERE id=$1', [row.user_id, await hashPassword(pw)]);
  await query('UPDATE password_resets SET used_at=now() WHERE id=$1', [row.id]);
  await query('DELETE FROM sessions WHERE user_id=$1', [row.user_id]);
  res.json({ ok: true });
}));

r.get('/sessions', requireAuth, ah(async (req, res) => {
  const rows = await many('SELECT id, created_at, last_seen_at, user_agent FROM sessions WHERE user_id=$1 AND expires_at > now() ORDER BY last_seen_at DESC', [req.user.id]);
  res.json({ sessions: rows.map((s) => ({ current: s.id === req.user.session_id, createdAt: s.created_at, lastSeenAt: s.last_seen_at, userAgent: s.user_agent })) });
}));

r.post('/logout-all', requireAuth, ah(async (req, res) => {
  await query('DELETE FROM sessions WHERE user_id=$1', [req.user.id]);
  await kickUser(req.user.id);
  await destroySession(req, res);
  res.json({ ok: true });
}));

r.delete('/account', requireAuth, ah(async (req, res) => {
  const { password: pw } = z.object({ password: z.string().min(1) }).parse(req.body);
  if (!(await verifyPassword(pw, req.user.password_hash))) throw bad('Password is incorrect.', { field: 'password' });
  const uid = req.user.id;
  // Remove personal data and content; keep moderation records (with the user id) for safety.
  await query(`UPDATE posts SET status='deleted' WHERE author_id=$1`, [uid]);
  await query(`UPDATE comments SET status='deleted' WHERE author_id=$1`, [uid]);
  await query(`UPDATE chat_messages SET status='deleted' WHERE author_id=$1`, [uid]);
  await query(`UPDATE dm_messages SET status='deleted' WHERE sender_id=$1`, [uid]);
  await query(`UPDATE users SET invited_by=NULL WHERE id=$1 OR invited_by=$1`, [uid]);
  for (const t of ['daily_votes WHERE user_id=$1', 'hot_take_votes WHERE user_id=$1', 'follows WHERE follower_id=$1 OR followee_id=$1', 'post_reactions WHERE user_id=$1', 'comment_reactions WHERE user_id=$1', 'bookmarks WHERE user_id=$1', 'advice_answer_reactions WHERE user_id=$1', 'community_members WHERE user_id=$1', 'category_follows WHERE user_id=$1', 'tag_follows WHERE user_id=$1', 'search_history WHERE user_id=$1', 'notifications WHERE user_id=$1 OR actor_id=$1', 'sessions WHERE user_id=$1']) {
    await query(`DELETE FROM ${t}`, [uid]);
  }
  await query(`UPDATE users SET status='deleted', email=$2, username=$3, display_name='Deleted account', bio='', avatar_url=NULL, password_hash='deleted', interests='{}', muted_words='{}' WHERE id=$1`,
    [uid, `deleted+${uid}@deleted.timu`, `deleted_${uid.slice(0, 8)}`]);
  await kickUser(uid);
  await destroySession(req, res);
  res.json({ ok: true });
}));

export default r;
