import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Icon from './Icon';
import PostCard from './PostCard';
import { Empty, Spinner } from './ui';

/**
 * Shows exactly ONE post at a time. Swipe left for the next post and right for
 * the previous one (touch or mouse drag), or use the Previous / Next buttons,
 * the ← → keys or a sideways trackpad swipe. The outgoing post finishes leaving
 * before the next one appears, so two posts are never on screen together.
 *
 * `feed` is a useInfinite() state. `renderItem(item, { onChange, onRemove, index })`
 * can replace the default post card (Advice Corner and the leaderboard use it).
 */
export default function SwipeDeck({ feed, empty, hideCommunity, renderItem, noun = 'post' }) {
  const { items, setItems, loadMore, hasMore, loading, initial, error, reload } = feed;
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const wheelLock = useRef(0);
  const item = items[index];
  const atEnd = index >= items.length - 1;

  // A fresh list (new category, tab or filter) always starts from its first post.
  useEffect(() => { if (initial) setIndex(0); }, [initial]);
  useEffect(() => { if (index >= items.length - 3 && hasMore && !loading) loadMore(); }, [index, items.length, hasMore, loading, loadMore]);
  useEffect(() => { if (index > 0 && index >= items.length && items.length) setIndex(items.length - 1); }, [index, items.length]);

  const next = () => { if (!atEnd) { setDir(1); setIndex((i) => i + 1); } };
  const prev = () => { if (index > 0) { setDir(-1); setIndex((i) => i - 1); } };
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  // Sideways trackpad swipe moves one post per gesture; vertical scrolling still scrolls the page.
  const onWheel = (e) => {
    if (Math.abs(e.deltaX) < 30 || Math.abs(e.deltaX) < Math.abs(e.deltaY) || Date.now() - wheelLock.current < 700) return;
    wheelLock.current = Date.now();
    if (e.deltaX > 0) next(); else prev();
  };
  const onDragEnd = (_, { offset, velocity }) => {
    if (offset.x < -80 || velocity.x < -500) next();
    else if (offset.x > 80 || velocity.x > 500) prev();
  };
  const onChange = (p) => setItems((list) => list.map((x) => (x.id === p.id ? p : x)));
  const onRemove = (p) => setItems((list) => list.filter((x) => x.id !== p.id));

  if (initial && loading) return <div className="deck"><div className="card deck-loading"><Spinner /></div></div>;
  if (error && !items.length) return <Empty emoji="📡" title="Couldn’t load this" action={<button className="btn btn-soft" onClick={reload}>Try again</button>}>{error.message}</Empty>;
  if (!item) return empty || <Empty emoji="🌱" title="Nothing here yet">Be the first to post something.</Empty>;

  const variants = {
    enter: (d) => ({ x: d > 0 ? 70 : -70, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (d) => ({ x: d > 0 ? -70 : 70, opacity: 0 }),
  };
  return (
    <div className="deck-wrap" onWheel={onWheel}>
      <div className="deck" aria-live="polite">
        <AnimatePresence initial={false} custom={dir} mode="wait">
          <motion.div key={item.id} className="deck-slide" custom={dir} variants={variants} initial="enter" animate="center" exit="exit"
            transition={{ duration: 0.18, ease: 'easeOut' }} drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.5} dragSnapToOrigin onDragEnd={onDragEnd}>
            {renderItem ? renderItem(item, { onChange, onRemove, index }) : <PostCard deck post={item} onChange={onChange} onRemove={onRemove} hideCommunity={hideCommunity} />}
          </motion.div>
        </AnimatePresence>
      </div>
      <nav className="deck-nav" aria-label={`Browse ${noun}s`}>
        <button className="btn btn-outline deck-btn" onClick={prev} disabled={index === 0}><Icon name="left" size={18} /> Previous</button>
        <span className="deck-count" aria-label={`${noun} ${index + 1} of ${items.length}${hasMore ? ' or more' : ''}`}>{index + 1}<span> / {items.length}{hasMore ? '+' : ''}</span></span>
        <button className="btn btn-primary deck-btn" onClick={next} disabled={atEnd}>{atEnd && loading ? 'Loading…' : 'Next'} <Icon name="right" size={18} /></button>
      </nav>
      <p className="deck-hint">Swipe left or right, or use the arrow keys</p>
    </div>
  );
}

/** A list we already hold in memory, shaped like useInfinite() for SwipeDeck. */
export function staticFeed(items, setItems, extra = {}) {
  return { items, setItems, loadMore: () => {}, hasMore: false, loading: false, initial: false, error: null, reload: () => {}, ...extra };
}
