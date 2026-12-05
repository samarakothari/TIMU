import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Modal } from './ui';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

// One shared request per page load, used by every streak widget.
let cache = null;
const listeners = new Set();
function loadStreak(force) {
  if (!cache || force) cache = api.get('/me/streak').catch(() => null);
  cache.then((s) => listeners.forEach((fn) => fn(s)));
  return cache;
}
export function useStreak() {
  const { user } = useAuth();
  const [s, setS] = useState(null);
  useEffect(() => {
    if (!user || user.streakEnabled === false) { setS(null); return undefined; }
    listeners.add(setS);
    loadStreak(false);
    return () => listeners.delete(setS);
  }, [user]);
  return s;
}

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const vibe = (n) => (n >= 100 ? 'Legendary. Actually iconic. 👑' : n >= 30 ? 'Main character energy 🌟' : n >= 7 ? 'You’re on a roll 🔥' : n >= 3 ? 'Heating up!' : 'Every streak starts with day one.');

export function StreakDetails({ open, onClose, s }) {
  if (!s) return null;
  const goal = s.nextMilestone;
  const pct = goal ? Math.round((s.current / goal) * 100) : 100;
  return (
    <Modal open={open} onClose={onClose} title="Your streak">
      <div className="streak-hero">
        <motion.div className="streak-flame" initial={{ scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 12 }}>🔥</motion.div>
        <div className="streak-num">{s.current}</div>
        <div className="small muted">day{s.current === 1 ? '' : 's'} in a row · best {s.best}</div>
        <p className="mt-8 bold">{vibe(s.current)}</p>
      </div>
      <div className="streak-week">
        {s.week.map((d) => (
          <div key={d.day} className={`sd ${d.active ? 'on' : ''} ${d.frozen ? 'frozen' : ''} ${d.today ? 'today' : ''}`}>
            <span className="dot">{d.active ? '🔥' : d.frozen ? '🧊' : ''}</span>
            <span className="tiny">{DOW[new Date(`${d.day}T12:00:00Z`).getUTCDay()]}</span>
          </div>
        ))}
      </div>
      {goal && (
        <div className="mt-16">
          <div className="row between small"><span>Next milestone</span><b>{goal} days</b></div>
          <div className="hbar mt-4"><div style={{ width: `${pct}%` }} /></div>
        </div>
      )}
      <div className="notice info mt-16"><span>🧊</span><span>{s.freezeReady ? 'Your weekly freeze is ready: if you miss a day, your streak is safe.' : 'You used your freeze this week, so it’s back in a few days.'} Streaks are private, only you can see yours.</span></div>
      <p className="tiny muted mt-12">Not your thing? <Link to="/settings/appearance" className="link" onClick={onClose}>Turn streaks off</Link></p>
    </Modal>
  );
}

export function StreakButton({ variant = 'nav' }) {
  const s = useStreak();
  const [open, setOpen] = useState(false);
  if (!s) return null;
  return (
    <>
      <button className={`streak-btn ${variant} ${s.current ? 'lit' : ''}`} onClick={() => setOpen(true)} aria-label={`${s.current} day streak`}>
        <span className="fl">🔥</span><b>{s.current}</b>{variant === 'nav' && <span className="label">day streak</span>}
      </button>
      <StreakDetails open={open} onClose={() => setOpen(false)} s={s} />
    </>
  );
}

/** A little celebration the first time each day your streak goes up. */
export function StreakCelebration() {
  const s = useStreak();
  const { user } = useAuth();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!s || !user || !s.today || s.current < 2) return;
    const key = `timu-streak-seen-${user.id}`;
    const seen = Number(localStorage.getItem(key) || 0);
    if (s.current > seen) { setShow(true); localStorage.setItem(key, String(s.current)); const t = setTimeout(() => setShow(false), 3800); return () => clearTimeout(t); }
    if (s.current < seen) localStorage.setItem(key, String(s.current));
    return undefined;
  }, [s, user]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="streak-pop" role="status" onClick={() => setShow(false)}
          initial={{ opacity: 0, y: 40, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20, scale: 0.9 }} transition={{ type: 'spring', stiffness: 320, damping: 20 }}>
          <motion.span className="big" animate={{ rotate: [0, -12, 12, -6, 0], scale: [1, 1.25, 1] }} transition={{ duration: 0.9 }}>🔥</motion.span>
          <div><b>{s.current}-day streak!</b><div className="small">{vibe(s.current)}</div></div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
