import { config } from '../config.js';
import { tooMany } from './errors.js';

/**
 * Sliding-window rate limiter (in-process). Limits are keyed by action and
 * user id (or IP for logged-out requests). For multi-instance deployments swap
 * the store for Redis — the interface stays the same.
 */
const buckets = new Map();

export const LIMITS = {
  // Per IP address, and a whole school or mobile network can share one.
  signup: { max: 30, windowMs: 60 * 60 * 1000 },
  login: { max: 10, windowMs: 15 * 60 * 1000 },
  post: { max: 8, windowMs: 60 * 60 * 1000 },
  comment: { max: 40, windowMs: 15 * 60 * 1000 },
  react: { max: 240, windowMs: 10 * 60 * 1000 },
  follow: { max: 60, windowMs: 60 * 60 * 1000 },
  report: { max: 30, windowMs: 60 * 60 * 1000 },
  upload: { max: 30, windowMs: 60 * 60 * 1000 },
  chat: { max: 30, windowMs: 60 * 1000 },
  // New people you contact per day (existing chats don’t count).
  chatStart: { max: 15, windowMs: 24 * 60 * 60 * 1000 },
  adviceRetry: { max: 6, windowMs: 60 * 60 * 1000 },
  search: { max: 120, windowMs: 60 * 1000 },
  appeal: { max: 5, windowMs: 24 * 60 * 60 * 1000 },
  support: { max: 5, windowMs: 60 * 60 * 1000 },
  reset: { max: 5, windowMs: 60 * 60 * 1000 },
  api: { max: 600, windowMs: 60 * 1000 },
};

export function hit(action, key) {
  if (config.disableRateLimits) return;
  const lim = LIMITS[action];
  if (!lim) return;
  const k = `${action}:${key}`;
  const now = Date.now();
  let arr = buckets.get(k);
  if (!arr) { arr = []; buckets.set(k, arr); }
  while (arr.length && arr[0] <= now - lim.windowMs) arr.shift();
  if (arr.length >= lim.max) {
    const retryAfter = Math.ceil((arr[0] + lim.windowMs - now) / 1000);
    throw tooMany(undefined, retryAfter);
  }
  arr.push(now);
}

export const limit = (action) => (req, _res, next) => {
  try {
    hit(action, req.user?.id || req.ip);
    next();
  } catch (e) { next(e); }
};

export function resetLimits() { buckets.clear(); }

// Periodically drop empty buckets so memory stays flat.
setInterval(() => {
  const now = Date.now();
  for (const [k, arr] of buckets) {
    const lim = LIMITS[k.split(':')[0]];
    if (!lim || !arr.length || arr[arr.length - 1] <= now - lim.windowMs) buckets.delete(k);
  }
}, 5 * 60 * 1000).unref();
