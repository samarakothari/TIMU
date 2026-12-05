import { many, query } from './db/index.js';
import { notify } from './lib/notify.js';

/** Background jobs: poll results, session cleanup. Safe to run on every instance. */
export async function runJobs() {
  const ended = await many(`UPDATE posts SET poll_notified=true WHERE type='poll' AND poll_ends_at <= now() AND NOT poll_notified AND status='published' RETURNING id, author_id, title`);
  for (const p of ended) {
    await notify({ userId: p.author_id, type: 'poll_ended', postId: p.id, data: { own: true } });
    const voters = await many(`SELECT user_id FROM poll_votes WHERE post_id=$1 LIMIT 500`, [p.id]);
    for (const v of voters) await notify({ userId: v.user_id, type: 'poll_ended', postId: p.id });
  }
  await query(`DELETE FROM sessions WHERE expires_at < now()`);
  await query(`DELETE FROM password_resets WHERE expires_at < now() - interval '1 day'`);
}

export function startJobs() {
  const tick = () => runJobs().catch((e) => console.error('[jobs]', e.message));
  setTimeout(tick, 5000).unref();
  return setInterval(tick, 60 * 1000).unref();
}
