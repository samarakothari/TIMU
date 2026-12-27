/** Where links that leave the app should point, and the name printed on pictures. */
export const SITE_NAME = 'timu.co.in';
export const linkTo = (path) => `${window.location.origin}${path}`;
export const whatsapp = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;

const KEY = 'timu.invitedBy';
const VALID = /^[a-z0-9._]{2,30}$/i;
/** Remember whose invite link brought this visitor here, until they sign up. */
export function rememberInvite(name) {
  if (VALID.test(name || '')) try { localStorage.setItem(KEY, name.toLowerCase()); } catch { /* private mode */ }
}
export function invitedBy() {
  try { const n = localStorage.getItem(KEY); return VALID.test(n || '') ? n : null; } catch { return null; }
}
export function forgetInvite() {
  try { localStorage.removeItem(KEY); } catch { /* private mode */ }
}
