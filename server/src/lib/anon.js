import crypto from 'node:crypto';
import { config } from '../config.js';

const ADJ = ['Cosmic','Velvet','Sunny','Misty','Electric','Quiet','Golden','Lunar','Neon','Cozy','Brave','Dreamy','Witty','Gentle','Fuzzy','Stormy','Mellow','Sparkly','Chill','Bold','Curious','Sleepy','Zesty','Breezy','Starry','Peachy','Minty','Lucky','Swift','Silver'];
const NOUN = ['Otter','Panda','Fox','Koala','Owl','Penguin','Dolphin','Lynx','Sparrow','Moth','Axolotl','Hedgehog','Raccoon','Capybara','Falcon','Turtle','Bunny','Seal','Firefly','Jellyfish','Lemur','Puffin','Quokka','Red Panda','Hummingbird','Narwhal','Deer','Wombat','Gecko','Corgi'];
const EMOJI = ['🦦','🐼','🦊','🐨','🦉','🐧','🐬','🐱','🐦','🦋','🦎','🦔','🦝','🐹','🦅','🐢','🐰','🦭','✨','🪼','🐒','🐦‍⬛','🦘','🐾','🐦','🦄','🦌','🐻','🦎','🐶'];
const COLORS = ['#fb7185','#f472b6','#d946ef','#a855f7','#8b5cf6','#6366f1','#3b82f6','#0ea5e9','#14b8a6','#22c55e','#f59e0b','#f97316'];

/**
 * Deterministic pseudonym for a user inside one post's discussion.
 * Same user + same post => same name, so threads stay readable, but the
 * name cannot be linked across posts or back to the account without the
 * server secret.
 */
export function anonIdentity(userId, postId) {
  const h = crypto.createHmac('sha256', config.appSecret).update(`${userId}:${postId}`).digest();
  const name = `${ADJ[h[0] % ADJ.length]} ${NOUN[h[1] % NOUN.length]}`;
  return { name, ...anonLook(name) };
}

export function anonLook(name) {
  // Visual identity derived from the stored name only (no user info).
  const h = crypto.createHash('sha256').update(name || 'anon').digest();
  const noun = NOUN.findIndex((n) => name?.endsWith(n));
  return { emoji: EMOJI[noun >= 0 ? noun : h[0] % EMOJI.length], color: COLORS[h[2] % COLORS.length] };
}

// Opaque, tamper-proof handles so the client can refer to an anonymous author
// (e.g. to unblock them) without ever learning their account id.
const key = () => crypto.createHash('sha256').update(`seal:${config.appSecret}`).digest();
export function seal(value) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(String(value), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64url');
}
export function unseal(token) {
  try {
    const buf = Buffer.from(String(token), 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
  } catch { return null; }
}
