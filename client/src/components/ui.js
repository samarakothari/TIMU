import React, { useEffect, useLayoutEffect, useRef, useState, createContext, useContext, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Icon from './Icon';
import { mediaUrl } from '../api/client';
import { CRISIS } from '../lib/constants';

export function Avatar({ user, size = 40, ring = false }) {
  if (!user) return <span className="avatar" style={{ width: size, height: size, background: 'var(--surface-3)' }} />;
  const style = { width: size, height: size, fontSize: size * 0.5, background: user.avatarUrl ? 'var(--surface-2)' : `linear-gradient(140deg, ${user.color || user.avatarColor || '#fb7185'}, color-mix(in srgb, ${user.color || user.avatarColor || '#fb7185'} 55%, #6366f1))` };
  const el = (
    <span className={`avatar ${user.anon ? 'anon' : ''}`} style={style} aria-hidden="true">
      {user.avatarUrl ? <img src={mediaUrl(user.avatarUrl)} alt="" loading="lazy" /> : <span>{user.emoji || user.avatarEmoji || '✨'}</span>}
    </span>
  );
  return ring ? <span className="avatar-ring">{el}</span> : el;
}

export function UserName({ user, link = true, showHandle = false }) {
  if (!user) return <span className="muted">[removed]</span>;
  if (user.anon) return <span className="row gap-6"><span>{user.displayName}</span><Icon name="ghost" size={14} style={{ color: 'var(--violet)' }} title="Anonymous" /></span>;
  if (user.deleted) return <span className="muted">Deleted account</span>;
  const inner = (
    <span className="row gap-6" style={{ minWidth: 0 }}>
      <span className="truncate">{user.displayName}</span>
      {user.isTeam && <span className="badge-team">TIMU</span>}
      {user.isDemo && <span className="badge-demo" title="Demo account for testing">Demo</span>}
      {showHandle && <span className="muted small" style={{ fontWeight: 450 }}>@{user.username}</span>}
    </span>
  );
  return link ? <Link to={`/u/${user.username}`} onClick={(e) => e.stopPropagation()}>{inner}</Link> : inner;
}

export const Spinner = ({ size = 22 }) => <span className="spinner" style={{ width: size, height: size }} role="status" aria-label="Loading" />;
export const PageLoading = () => <div className="page-loading"><Spinner size={28} /></div>;

export function Empty({ emoji = '🌙', title, children, action }) {
  return (
    <div className="empty">
      <div className="em">{emoji}</div>
      {title && <h3>{title}</h3>}
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function PostSkeleton() {
  return (
    <div className="card post-card" aria-hidden="true">
      <div className="row gap-10"><div className="sk" style={{ width: 40, height: 40, borderRadius: '50%' }} /><div className="stack gap-6 grow"><div className="sk" style={{ width: '38%', height: 12 }} /><div className="sk" style={{ width: '22%', height: 10 }} /></div></div>
      <div className="sk mt-16" style={{ width: '70%', height: 18 }} />
      <div className="sk mt-8" style={{ width: '100%', height: 12 }} />
      <div className="sk mt-8" style={{ width: '92%', height: 12 }} />
      <div className="sk mt-8" style={{ width: '55%', height: 12 }} />
      <div className="row gap-12 mt-16 mb-8"><div className="sk" style={{ width: 70, height: 26 }} /><div className="sk" style={{ width: 50, height: 26 }} /><div className="sk" style={{ width: 50, height: 26 }} /></div>
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span />
    </label>
  );
}

export function Tabs({ tabs, value, onChange, layoutId = 'tabink' }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={value === t.key} className={`tab ${value === t.key ? 'active' : ''}`} onClick={() => onChange(t.key)}>
          {t.label}{t.count ? <span className="count" style={{ marginLeft: 6 }}>{t.count}</span> : null}
          {value === t.key && <motion.span layoutId={layoutId} className="tab-ink" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, size }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
          <motion.div className={`modal ${size || ''}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}
            initial={{ opacity: 0, y: 30, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 30, scale: 0.98 }} transition={{ type: 'spring', stiffness: 380, damping: 34 }}>
            {title !== undefined && (
              <div className="modal-head">
                <h2>{title}</h2>
                <button className="icon-btn sm" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>
              </div>
            )}
            <div className="modal-body">{children}</div>
            {footer && <div className="modal-foot">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Popover menu anchored to a trigger. */
export function Menu({ trigger, children, align = 'right', width }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const ref = useRef(null);
  const menuRef = useRef(null);
  useLayoutEffect(() => {
    if (!open || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const w = width || 230;
    let left = align === 'right' ? r.right - w : r.left;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    const below = r.bottom + 6;
    const menuH = menuRef.current?.offsetHeight || 260;
    const top = below + menuH > window.innerHeight - 8 ? Math.max(8, r.top - menuH - 6) : below;
    setPos({ top, left, width: w });
  }, [open, align, width]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!menuRef.current?.contains(e.target) && !ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    const scroll = () => setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', scroll, true);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); window.removeEventListener('scroll', scroll, true); };
  }, [open]);
  return (
    <>
      <span ref={ref} onClick={(e) => { e.stopPropagation(); e.preventDefault(); setOpen((o) => !o); }} style={{ display: 'inline-flex' }}>{trigger}</span>
      {open && createPortal(
        <motion.div ref={menuRef} className="menu" role="menu" style={{ position: 'fixed', top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: pos?.width }}
          initial={{ opacity: 0, scale: 0.96, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.14 }}
          onClick={(e) => { e.stopPropagation(); if (e.target.closest('[data-close]')) setOpen(false); }}>
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </motion.div>,
        document.body,
      )}
    </>
  );
}
export const MenuItem = ({ icon, children, onClick, danger, to }) => {
  const content = <>{icon && <Icon name={icon} size={18} />}<span>{children}</span></>;
  if (to) return <Link to={to} className={`menu-item ${danger ? 'danger' : ''}`} data-close role="menuitem">{content}</Link>;
  return <button className={`menu-item ${danger ? 'danger' : ''}`} onClick={onClick} data-close role="menuitem">{content}</button>;
};
export const MenuSep = () => <div className="menu-sep" />;

/** Renders user text safely with clickable mentions, hashtags and links (never as HTML). */
const TOKEN_RE = /(https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])|(@[a-zA-Z0-9_.]{3,20})|(#[a-zA-Z0-9][a-zA-Z0-9-]{0,29})/g;
export function RichText({ text, className }) {
  if (!text) return null;
  const parts = [];
  let last = 0;
  let m;
  let i = 0;
  TOKEN_RE.lastIndex = 0;
  while ((m = TOKEN_RE.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1]) parts.push(<a key={i++} href={m[1]} className="link" target="_blank" rel="noopener noreferrer nofollow ugc" onClick={(e) => e.stopPropagation()}>{m[1].replace(/^https?:\/\//, '').slice(0, 48)}</a>);
    else if (m[2]) parts.push(<Link key={i++} to={`/u/${m[2].slice(1)}`} className="mention" onClick={(e) => e.stopPropagation()}>{m[2]}</Link>);
    else if (m[3]) parts.push(<Link key={i++} to={`/tags/${m[3].slice(1).toLowerCase()}`} className="tag" onClick={(e) => e.stopPropagation()}>{m[3]}</Link>);
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <div className={className}>{parts}</div>;
}

export function CrisisCard({ resources = CRISIS, onClose }) {
  return (
    <div className="support-card">
      <div className="row between gap-8">
        <h3>💜 {resources.title}</h3>
        {onClose && <button className="icon-btn sm" onClick={onClose} aria-label="Dismiss"><Icon name="x" size={16} /></button>}
      </div>
      <p className="small mt-8">{resources.body}</p>
      <div className="mt-12">
        {resources.lines.map((l) => (
          <div className="support-line" key={l.name}><span><b>{l.name}</b> <span className="tiny" style={{ opacity: 0.75 }}>· {l.region}</span></span><span style={{ fontWeight: 650, textAlign: 'right' }}>{l.contact}</span></div>
        ))}
      </div>
      <p className="tiny mt-8" style={{ opacity: 0.8 }}>If you’re in immediate danger, contact local emergency services. Talking to a trusted adult can help too.</p>
    </div>
  );
}

export function Lightbox({ src, onClose }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return createPortal(
    <div className="lightbox" onClick={onClose}>
      <button className="icon-btn" aria-label="Close"><Icon name="x" /></button>
      <img src={src} alt="" />
    </div>,
    document.body,
  );
}

// ---------- Confirm dialog (promise-based) ----------
const ConfirmCtx = createContext(null);
export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const confirm = useCallback((opts) => new Promise((resolve) => setState({ ...opts, resolve })), []);
  const close = (v) => { state?.resolve(v); setState(null); };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Modal open={!!state} onClose={() => close(false)} title={state?.title || 'Are you sure?'}
        footer={<><button className="btn btn-soft" onClick={() => close(false)}>Cancel</button><button className={`btn ${state?.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => close(true)}>{state?.confirmLabel || 'Confirm'}</button></>}>
        <p className="muted">{state?.body}</p>
      </Modal>
    </ConfirmCtx.Provider>
  );
}
export const useConfirm = () => useContext(ConfirmCtx);

export function useInfinite(fetchPage, deps) {
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [initial, setInitial] = useState(true);
  const reqId = useRef(0);
  const load = useCallback(async (reset = false) => {
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPage(reset ? 0 : cursor);
      if (id !== reqId.current) return;
      setItems((prev) => {
        const base = reset ? [] : prev;
        const seen = new Set(base.map((x) => x.id));
        return [...base, ...(data.items || []).filter((x) => !seen.has(x.id))];
      });
      setCursor(data.nextCursor ?? 0);
      setHasMore(data.nextCursor != null);
    } catch (e) {
      if (id === reqId.current) setError(e);
    } finally {
      if (id === reqId.current) { setLoading(false); setInitial(false); }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, ...deps]);
  useEffect(() => { setInitial(true); setItems([]); setCursor(0); setHasMore(true); load(true); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { items, setItems, loadMore: () => !loading && hasMore && load(false), reload: () => load(true), hasMore, loading, error, initial };
}

/**
 * Chain several paged sources into one never-ending feed: when the first runs out,
 * keep going with the next ("more you might like"), skipping posts already shown.
 * Cursors look like "phase:offset".
 */
export function chainSources(sources) {
  return async (cursor) => {
    let [phase, offset] = typeof cursor === 'string' ? cursor.split(':').map(Number) : [0, cursor || 0];
    for (; phase < sources.length; phase += 1, offset = 0) {
      const data = await sources[phase](offset);
      if (data.nextCursor != null) return { ...data, nextCursor: `${phase}:${data.nextCursor}` };
      if (data.items?.length || phase === sources.length - 1) {
        return { ...data, nextCursor: phase < sources.length - 1 ? `${phase + 1}:0` : null, phaseEnded: phase };
      }
    }
    return { items: [], nextCursor: null };
  };
}

export function Sentinel({ onVisible, disabled }) {
  const ref = useRef(null);
  useEffect(() => {
    if (disabled || !ref.current) return undefined;
    const io = new IntersectionObserver((entries) => entries[0].isIntersecting && onVisible(), { rootMargin: '600px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [onVisible, disabled]);
  return <div ref={ref} style={{ height: 1 }} />;
}
