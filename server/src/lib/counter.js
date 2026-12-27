import { one } from '../db/index.js';
import { config } from '../config.js';

export const COUNTER_START = 2800;
const SLOT = 20 * 60 * 1000; // one step per 20-minute slot, at an uneven moment inside it

const jitter = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
/** Promotional number: 2,800 at launch, then a steady climb that never goes down. */
export function promoCount(startedAt, now = Date.now()) {
  const elapsed = Math.max(0, now - new Date(startedAt).getTime());
  const slot = Math.floor(elapsed / SLOT);
  return COUNTER_START + slot + ((elapsed % SLOT) / SLOT >= 0.1 + 0.8 * jitter(slot) ? 1 : 0);
}

let cache = null;
/**
 * The number in the header. `kind` tells the app how to label it:
 *  - 'promo': an invented, clearly labelled promotional counter
 *  - 'real':  sign-ups actually recorded in the database (used as soon as they
 *             overtake the promo number, or always with COUNTER_MODE=real)
 */
export async function counter() {
  if (cache && Date.now() - cache.at < 10_000) return cache.value;
  // Everyone who ever signed up, so deletions never make it drop. Example and TIMU-run accounts don't count.
  const { n } = await one(`SELECT count(*)::int AS n FROM users WHERE NOT is_demo AND NOT is_editorial`);
  const meta = await one(`SELECT created_at FROM app_meta WHERE key='counter'`);
  const promo = promoCount(meta.created_at);
  const value = config.counterMode === 'real' || n >= promo ? { count: n, kind: 'real' } : { count: promo, kind: 'promo' };
  cache = { at: Date.now(), value };
  return value;
}
