export function timeAgo(date) {
  const d = new Date(date);
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 45) return 'now';
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 604800) return `${Math.round(s / 86400)}d`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}
export const fullDate = (date) => new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export function compact(n) {
  if (n == null) return '';
  if (n < 1000) return String(n);
  if (n < 1e6) return `${(n / 1000).toFixed(n < 1e4 ? 1 : 0).replace(/\.0$/, '')}k`;
  return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}m`;
}
export const plural = (n, one, many = `${one}s`) => `${compact(n)} ${n === 1 ? one : many}`;
export function timeLeft(date) {
  const ms = new Date(date) - Date.now();
  if (ms <= 0) return 'Closed';
  const h = Math.floor(ms / 36e5);
  if (h >= 24) return `${Math.round(h / 24)}d left`;
  if (h >= 1) return `${h}h left`;
  return `${Math.max(1, Math.round(ms / 6e4))}m left`;
}
