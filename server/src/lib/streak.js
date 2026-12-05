import { many, one, query } from '../db/index.js';

export const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100, 365];
const BADGE_AT = { 7: 'streak_7', 30: 'streak_30', 100: 'streak_100' };
const FREEZE_EVERY = 7; // one missed day is forgiven per 7 days

const dayStr = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return dayStr(d); };

/**
 * Consecutive days a person opened TIMU. One missed day per week is covered by an
 * automatic "freeze" so a single busy day never wipes out progress.
 */
export async function computeStreak(userId) {
  const { today } = await one(`SELECT to_char(current_date, 'YYYY-MM-DD') AS today`);
  const rows = await many(`SELECT to_char(day, 'YYYY-MM-DD') AS d FROM activity_days WHERE user_id=$1 AND day > current_date - 400`, [userId]);
  const active = new Set(rows.map((r) => r.d));
  const frozen = new Set();
  let cursor = active.has(today) ? today : addDays(today, -1);
  let current = 0;
  let lastFreezeAt = null; // streak position where the last freeze was used
  let steps = 0;
  while (steps < 400) {
    if (active.has(cursor)) current += 1;
    else if (current > 0 && (lastFreezeAt === null || steps - lastFreezeAt >= FREEZE_EVERY) && active.has(addDays(cursor, -1))) {
      frozen.add(cursor); lastFreezeAt = steps;
    } else break;
    cursor = addDays(cursor, -1); steps += 1;
  }
  const week = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = addDays(today, -i);
    week.push({ day: d, active: active.has(d), frozen: frozen.has(d), today: i === 0 });
  }
  const freezeReady = lastFreezeAt === null || lastFreezeAt >= FREEZE_EVERY;
  return { current, today: active.has(today), week, freezeReady, nextMilestone: STREAK_MILESTONES.find((m) => m > current) || null };
}

/** Called once per user per day, the first time they're active that day. */
export async function onNewActiveDay(userId) {
  const u = await one(`SELECT streak_enabled, best_streak FROM users WHERE id=$1`, [userId]);
  if (!u) return;
  const s = await computeStreak(userId);
  if (s.current > u.best_streak) await query(`UPDATE users SET best_streak=$2 WHERE id=$1`, [userId, s.current]);
  if (!u.streak_enabled) return;
  const { award } = await import('./badges.js');
  if (BADGE_AT[s.current]) await award(userId, BADGE_AT[s.current]);
  else if (STREAK_MILESTONES.includes(s.current)) {
    const { notify } = await import('./notify.js');
    await notify({ userId, type: 'streak', data: { days: s.current } });
  }
}
