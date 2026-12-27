import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const isProd = env.NODE_ENV === 'production';

if (isProd && !env.APP_SECRET) {
  throw new Error('APP_SECRET must be set in production (used to derive anonymous identities).');
}

export const config = {
  isProd,
  isTest: env.NODE_ENV === 'test',
  port: Number(env.PORT || 4000),
  root,
  databaseUrl: env.DATABASE_URL || '',
  // When no DATABASE_URL is set, an embedded Postgres (PGlite) is used.
  // PGLITE_DIR=memory keeps it in memory (tests).
  pgliteDir: env.PGLITE_DIR || path.join(root, '.data', 'pglite'),
  uploadDir: env.UPLOAD_DIR || path.join(root, '.data', 'uploads'),
  publicUploadBase: env.PUBLIC_UPLOAD_BASE || '/uploads',
  appSecret: env.APP_SECRET || 'dev-only-secret-' + crypto.createHash('sha256').update(root).digest('hex').slice(0, 16),
  clientOrigins: (env.CLIENT_ORIGIN || 'http://localhost:3000').split(',').map((s) => s.trim()).filter(Boolean),
  clientUrl: env.CLIENT_URL || (env.CLIENT_ORIGIN || 'http://localhost:3000').split(',')[0],
  cookieDomain: env.COOKIE_DOMAIN || undefined,
  cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : isProd,
  cookieSameSite: env.COOKIE_SAMESITE || 'lax',
  sessionDays: Number(env.SESSION_DAYS || 30),
  minAge: Number(env.MIN_SIGNUP_AGE || 13),
  maxAge: Number(env.MAX_SIGNUP_AGE || 22),
  adminEmails: (env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  alertEmail: env.SAFETY_ALERT_EMAIL || '',
  smtpUrl: env.SMTP_URL || '',
  mailFrom: env.MAIL_FROM || 'TIMU Safety <no-reply@timu.co.in>',
  trustProxy: env.TRUST_PROXY ? Number(env.TRUST_PROXY) : (isProd ? 1 : 0),
  // AI features (funny Advice Corner answers, daily TIMU drafts). Off until a key is set.
  ai: {
    apiKey: env.NODE_ENV === 'test' ? '' : env.ANTHROPIC_API_KEY || '',
    model: env.AI_MODEL || 'claude-opus-5-6',
  },
  daily: {
    enabled: env.DAILY_TIMUS !== 'false',
    count: Math.min(Math.max(Number(env.DAILY_TIMU_COUNT || 10), 1), 20),
    hourUtc: Number(env.DAILY_TIMU_HOUR_UTC || 1),
    // 'review' waits for a staff member; 'auto' publishes whatever passes the safety filters cleanly.
    publish: env.DAILY_TIMU_PUBLISH === 'auto' ? 'auto' : 'review',
  },
  // New example posts and advice load by themselves after a deploy. LOAD_EXAMPLE_CONTENT=false stops that.
  loadExamples: env.LOAD_EXAMPLE_CONTENT ? env.LOAD_EXAMPLE_CONTENT === 'true' : isProd,
  disableRateLimits: env.DISABLE_RATE_LIMITS === 'true',
};
