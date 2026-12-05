import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { REACTIONS, COMMENT_REACTIONS } from '../lib/constants';
import { compact } from '../lib/format';
import Icon from './Icon';

/**
 * Tap: toggles your last-used / default reaction ("Relatable").
 * Long-press or hover: opens the reaction picker.
 */
export function ReactionButton({ reactions, onReact, disabled, size = 'md', comment = false }) {
  const SET = comment ? COMMENT_REACTIONS : REACTIONS;
  const REACTION_MAP = Object.fromEntries(SET.map((r) => [r.key, r]));
  const fallback = comment ? 'relatable' : 'funny';
  const [open, setOpen] = useState(false);
  const [burst, setBurst] = useState(null);
  const timer = useRef(null);
  const hoverTimer = useRef(null);
  const wrap = useRef(null);
  const mine = reactions?.mine;
  const total = reactions?.total || 0;
  const top = Object.entries(reactions?.counts || {}).filter(([k, n]) => n > 0 && REACTION_MAP[k]).sort((a, b) => b[1] - a[1]).slice(0, 3);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const choose = (kind) => {
    setOpen(false);
    if (disabled) return;
    const next = mine === kind ? null : kind;
    if (next) { setBurst({ id: Date.now(), emoji: REACTION_MAP[next].emoji }); if (navigator.vibrate) navigator.vibrate(8); }
    onReact(next);
  };
  const onPointerDown = () => { timer.current = setTimeout(() => { setOpen(true); timer.current = null; }, 380); };
  const onPointerUp = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; choose(mine || fallback); } };
  const onPointerLeave = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };

  return (
    <span className="react-wrap" ref={wrap}
      onMouseEnter={() => { hoverTimer.current = setTimeout(() => setOpen(true), 450); }}
      onMouseLeave={() => { clearTimeout(hoverTimer.current); }}>
      <button type="button" className={`act ${mine ? 'on' : ''}`} disabled={disabled} aria-label={mine && REACTION_MAP[mine] ? `You reacted ${REACTION_MAP[mine].label}. Change reaction` : 'React'}
        onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerLeave={onPointerLeave} onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((o) => !o); } }}
        style={size === 'sm' ? { height: 28, padding: '0 8px', fontSize: 12.5 } : undefined}>
        {mine && REACTION_MAP[mine] ? <motion.span key={mine} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }} style={{ fontSize: size === 'sm' ? 15 : 18 }}>{REACTION_MAP[mine].emoji}</motion.span>
          : top.length ? <span className="react-summary">{top.map(([k]) => <span key={k} className="em">{REACTION_MAP[k].emoji}</span>)}</span>
            : <Icon name="sparkle" size={size === 'sm' ? 16 : 19} />}
        <span style={{ marginLeft: top.length && !mine ? 4 : 0 }}>{total ? compact(total) : (size === 'sm' ? '' : 'React')}</span>
      </button>
      <AnimatePresence>
        {burst && (
          <motion.span key={burst.id} className="burst" style={{ left: 10, top: -6 }} initial={{ opacity: 1, y: 0, scale: 0.6 }} animate={{ opacity: 0, y: -46, scale: 1.6 }} exit={{ opacity: 0 }} transition={{ duration: 0.8, ease: 'easeOut' }} onAnimationComplete={() => setBurst(null)}>{burst.emoji}</motion.span>
        )}
        {open && (
          <motion.div className="react-picker" role="menu" initial={{ opacity: 0, y: 8, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.95 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
            {SET.map((r, i) => (
              <motion.button key={r.key} type="button" className={`react-opt ${mine === r.key ? 'on' : ''}`} onClick={() => choose(r.key)} aria-label={r.label}
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
                {r.emoji}<span className="tip">{r.label}{reactions?.counts?.[r.key] ? ` · ${reactions.counts[r.key]}` : ''}</span>
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  );
}

export function ReactionBreakdown({ reactions }) {
  const list = REACTIONS.filter((r) => reactions?.counts?.[r.key] > 0);
  if (!list.length) return null;
  return (
    <div className="row gap-6 wrap">
      {list.map((r) => <span key={r.key} className="chip sm" title={r.label}>{r.emoji} {compact(reactions.counts[r.key])}</span>)}
    </div>
  );
}
