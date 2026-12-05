import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const bad = (msg, extra) => new HttpError(400, msg, extra);
export const unauthorized = (msg = 'Please log in to continue.') => new HttpError(401, msg);
export const forbidden = (msg = "You don't have permission to do that.") => new HttpError(403, msg);
export const notFound = (msg = 'Not found.') => new HttpError(404, msg);
export const conflict = (msg) => new HttpError(409, msg);
export const tooMany = (msg = "You're doing that too fast. Take a breather and try again soon.", retryAfter) =>
  new HttpError(429, msg, retryAfter ? { retryAfter } : {});

/** Wrap async route handlers so rejected promises reach the error middleware. */
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function errorMiddleware(err, req, res, _next) {
  if (err instanceof ZodError) {
    const issue = err.issues[0];
    const field = issue?.path?.join('.');
    return res.status(400).json({ error: issue?.message ? (field ? `${field}: ${issue.message}` : issue.message) : 'Invalid input.', field });
  }
  if (err instanceof HttpError) {
    if (err.extra?.retryAfter) res.set('Retry-After', String(err.extra.retryAfter));
    return res.status(err.status).json({ error: err.message, ...err.extra });
  }
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'That request is too large.' });
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Images must be 8 MB or smaller.' });
  if (err?.message === 'Not allowed by CORS') return res.status(403).json({ error: 'Origin not allowed.' });
  console.error('[error]', req.method, req.originalUrl, err);
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
}
