// Thin fetch wrapper for the TIMU API. Sessions are httpOnly cookies, so every
// request is sent with credentials. A custom header guards against CSRF.
export const API_BASE = (process.env.REACT_APP_API_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `Request failed (${status})`);
    this.status = status;
    this.body = body || {};
  }
}

async function request(method, path, body, { signal } = {}) {
  const opts = { method, credentials: 'include', headers: { 'x-timu-client': '1' }, signal };
  if (body instanceof FormData) opts.body = body;
  else if (body !== undefined) {
    opts.headers['content-type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`${API_BASE}/api${path}`, opts);
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError(0, { error: 'Can’t reach TIMU right now. Check your connection and try again.' });
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new CustomEvent('timu:unauthorized'));
    throw new ApiError(res.status, data);
  }
  return data;
}

export const api = {
  get: (p, o) => request('GET', p, undefined, o),
  post: (p, b = {}, o) => request('POST', p, b, o),
  patch: (p, b = {}, o) => request('PATCH', p, b, o),
  del: (p, b, o) => request('DELETE', p, b, o),
  upload: (file, kind = 'post') => {
    const fd = new FormData();
    fd.append('file', file);
    return request('POST', `/uploads?kind=${kind}`, fd);
  },
};

export const qs = (obj) => {
  const p = new URLSearchParams();
  Object.entries(obj).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const mediaUrl = (url) => (!url ? url : /^https?:/.test(url) ? url : `${API_BASE}${url}`);
