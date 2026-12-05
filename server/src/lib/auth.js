import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { config } from '../config.js';
import { one, query } from '../db/index.js';
import { unauthorized, forbidden } from './errors.js';

const scrypt = promisify(crypto.scrypt);
export const SESSION_COOKIE = 'timu_session';

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  const [alg, saltB64, keyB64] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const key = Buffer.from(keyB64, 'base64');
  const test = await scrypt(password, Buffer.from(saltB64, 'base64'), key.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(key, test);
}

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export async function createSession(res, userId, userAgent) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + config.sessionDays * 864e5);
  await query('INSERT INTO sessions(id, user_id, expires_at, user_agent) VALUES ($1,$2,$3,$4)', [sha(token), userId, expires, (userAgent || '').slice(0, 300)]);
  res.cookie(SESSION_COOKIE, token, cookieOptions(expires));
  return token;
}

export function cookieOptions(expires) {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    domain: config.cookieDomain,
    path: '/',
    ...(expires ? { expires } : {}),
  };
}

export async function destroySession(req, res) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) await query('DELETE FROM sessions WHERE id = $1', [sha(token)]);
  res.clearCookie(SESSION_COOKIE, cookieOptions());
}

export async function userFromToken(token) {
  if (!token) return null;
  const row = await one(
    `SELECT u.*, s.id AS session_id, s.last_seen_at AS session_seen FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = $1 AND s.expires_at > now()`,
    [sha(token)],
  );
  if (!row || row.status === 'deleted' || row.status === 'banned') return null;
  // Lift expired suspensions automatically.
  if (row.status === 'suspended' && row.suspended_until && new Date(row.suspended_until) <= new Date()) {
    await query(`UPDATE users SET status='active', suspended_until=NULL WHERE id=$1`, [row.id]);
    row.status = 'active';
    row.suspended_until = null;
  }
  return row;
}

const lastTouch = new Map();
async function touch(user) {
  const now = Date.now();
  if (now - (lastTouch.get(user.id) || 0) < 5 * 60 * 1000) return;
  lastTouch.set(user.id, now);
  await query('UPDATE users SET last_active_at = now() WHERE id = $1', [user.id]);
  await query('UPDATE sessions SET last_seen_at = now() WHERE id = $1', [user.session_id]);
  const day = await query('INSERT INTO activity_days(user_id, day) VALUES ($1, current_date) ON CONFLICT DO NOTHING', [user.id]);
  if (day.rowCount) import('./streak.js').then((m) => m.onNewActiveDay(user.id)).catch((e) => console.error('[streak]', e.message));
}

/** Attaches req.user when a valid session cookie is present. Never rejects. */
export async function sessionMiddleware(req, _res, next) {
  try {
    const user = await userFromToken(req.cookies?.[SESSION_COOKIE]);
    if (user) {
      req.user = user;
      touch(user).catch(() => {});
    }
    next();
  } catch (e) { next(e); }
}

export function requireAuth(req, _res, next) {
  if (!req.user) return next(unauthorized());
  next();
}

/** For actions that create content: suspended accounts can read but not write. */
export function requireActive(req, _res, next) {
  if (!req.user) return next(unauthorized());
  if (req.user.status === 'suspended') {
    const until = req.user.suspended_until ? new Date(req.user.suspended_until).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'further notice';
    return next(forbidden(`Your account is suspended until ${until}. You can still read, and you can appeal from Settings → Account standing.`));
  }
  next();
}

export const isStaff = (user) => user && (user.role === 'admin' || user.role === 'moderator');
export function requireStaff(req, _res, next) {
  if (!isStaff(req.user)) return next(forbidden());
  next();
}
export function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') return next(forbidden());
  next();
}

export function ageFrom(birthDate) {
  const b = new Date(birthDate);
  const now = new Date();
  let age = now.getUTCFullYear() - b.getUTCFullYear();
  const m = now.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < b.getUTCDate())) age--;
  return age;
}
export const isMinor = (user) => ageFrom(user.birth_date) < 18;

export const newResetToken = () => {
  const token = crypto.randomBytes(32).toString('base64url');
  return { token, id: sha(token) };
};
export const hashToken = sha;

/** CSRF defence: state-changing requests must be JSON/multipart from an allowed origin. */
export function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (origin && !config.clientOrigins.includes(origin) && !config.isTest) {
    return res.status(403).json({ error: 'Origin not allowed.' });
  }
  if (req.get('x-timu-client') !== '1') {
    return res.status(403).json({ error: 'Missing client header.' });
  }
  next();
}
