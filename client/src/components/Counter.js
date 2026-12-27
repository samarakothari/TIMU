import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';

// One shared value, so every counter on screen agrees and it never restarts between pages.
let latest = null;
let started = false;
const listeners = new Set();
const load = () => api.get('/counter').then((d) => {
  if (latest && latest.kind === d.kind && d.count < latest.count) return; // never counts down
  latest = d;
  listeners.forEach((fn) => fn(d));
}).catch(() => {});

function useCounter() {
  const [value, setValue] = useState(latest);
  useEffect(() => {
    listeners.add(setValue);
    if (latest) setValue(latest);
    if (!started) {
      started = true;
      load();
      setInterval(() => { if (!document.hidden) load(); }, 60000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
    }
    return () => listeners.delete(setValue);
  }, []);
  return value;
}

// Pick up from the number this person saw last time; the count began at 2,800.
const lastSeen = () => { try { return Math.max(2800, Number(localStorage.getItem('timu.counter')) || 0); } catch { return 2800; } };

/** Rolls smoothly from the number on screen to the new one. */
function useRoll(target) {
  const [n, setN] = useState(() => (target == null ? null : target));
  const shown = useRef(n);
  useEffect(() => {
    if (target == null) return undefined;
    const from = Math.min(target, shown.current ?? lastSeen());
    const set = (v) => { shown.current = v; setN(v); if (v === target) { try { localStorage.setItem('timu.counter', String(v)); } catch { /* private mode */ } } };
    if (from === target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { set(target); return undefined; }
    const ms = Math.min(1400, 500 + Math.abs(target - from) * 15);
    const t0 = performance.now();
    let raf;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      set(Math.round(from + (target - from) * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // Animation frames pause in background tabs; make sure the number still lands.
    const done = setTimeout(() => set(target), ms + 200);
    return () => { cancelAnimationFrame(raf); clearTimeout(done); };
  }, [target]);
  return n;
}

/**
 * How many people are on TIMU. While the server reports a promotional number,
 * it's labelled "promo" so nobody mistakes it for verified sign-ups.
 */
export default function Counter({ className = '' }) {
  const value = useCounter();
  const n = useRoll(value?.count);
  if (!value || n == null) return null;
  const promo = value.kind === 'promo';
  return (
    <span className={`counter ${className}`} title={promo ? 'Promotional counter: this isn’t the number of registered accounts.' : 'People who have signed up to TIMU'}>
      <span className="counter-dot" aria-hidden="true" />
      <b>{n.toLocaleString('en-IN')}</b>
      <span className="counter-label">on TIMU</span>
      {promo && <span className="counter-promo">promo</span>}
    </span>
  );
}
