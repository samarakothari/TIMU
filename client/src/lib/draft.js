/**
 * What a visitor wrote before they had an account. It lives in this tab only,
 * so it can be waiting in the composer once they have signed up or logged in.
 */
const KEY = 'timu:draft';

export function saveDraft(draft) {
  try { sessionStorage.setItem(KEY, JSON.stringify(draft)); } catch { /* storage is off: they will need to retype it */ }
}
export function readDraft() {
  try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; }
}
export function clearDraft() {
  try { sessionStorage.removeItem(KEY); } catch { /* nothing saved */ }
}
/** Where to go after signing in: back to an unfinished post, or to `other`. */
export const afterAuth = (other = '/') => {
  const d = readDraft();
  return d ? `/create${d.search || ''}` : other;
};
