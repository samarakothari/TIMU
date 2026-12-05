import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion';
import Icon from './Icon';
import { Avatar, UserName, RichText, Empty, Spinner } from './ui';
import { PostMeta, Poll, ImageGrid, sharePost } from './PostCard';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { REACTIONS } from '../lib/constants';
import { compact } from '../lib/format';

/**
 * One post at a time. Swipe up or left (or scroll down, or press ↓ / →) for the
 * next one; swipe down or right (scroll up, ↑ / ←) to go back. Works with touch,
 * mouse drag, trackpad/mouse-wheel and keyboard. Double-tap reacts 😂.
 */
export default function SwipeDeck({ feed, full = false }) {
  const { items, setItems, loadMore, hasMore, loading, initial } = feed;
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const wheelLock = useRef(0);
  const post = items[index];

  useEffect(() => { if (index >= items.length - 3 && hasMore && !loading) loadMore(); }, [index, items.length, hasMore, loading, loadMore]);
  useEffect(() => { if (index > 0 && index >= items.length && items.length) setIndex(items.length - 1); }, [index, items.length]);
  const next = () => { if (index < items.length - 1) { setDir(1); setIndex((i) => i + 1); } };
  const prev = () => { if (index > 0) { setDir(-1); setIndex((i) => i - 1); } };
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (['ArrowRight', 'ArrowDown', 'j'].includes(e.key)) { e.preventDefault(); next(); }
      if (['ArrowLeft', 'ArrowUp', 'k'].includes(e.key)) { e.preventDefault(); prev(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  // Mouse wheel / trackpad scroll moves one story per gesture.
  const onWheel = (e) => {
    if (Math.abs(e.deltaY) < 25 || Date.now() - wheelLock.current < 650) return;
    wheelLock.current = Date.now();
    if (e.deltaY > 0) next(); else prev();
  };
  const replace = (p) => setItems((list) => list.map((x) => (x.id === p.id ? p : x)));

  if (initial && loading) return <div className={`deck ${full ? 'full' : ''}`}><div className="deck-card loading-card"><Spinner /></div></div>;
  if (!post) return <Empty emoji="🤦" title="Nothing here yet">Be the first to share a TIMU.</Empty>;

  return (
    <div className={`deck-wrap ${full ? 'full' : ''}`} onWheel={onWheel}>
      <div className={`deck ${full ? 'full' : ''}`}>
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <DeckCard key={post.id} post={post} dir={dir} onNext={next} onPrev={prev} onChange={replace} />
        </AnimatePresence>
      </div>
      <div className="deck-nav" aria-label="Story navigation">
        <button className="round" onClick={prev} disabled={index === 0} aria-label="Previous story"><Icon name="up" /></button>
        <span className="deck-count">{index + 1}<span>/{items.length}{hasMore ? '+' : ''}</span></span>
        <button className="round" onClick={next} disabled={index >= items.length - 1 && !hasMore} aria-label="Next story"><Icon name="down" /></button>
      </div>
      <p className="deck-hint">Swipe or scroll for the next one</p>
    </div>
  );
}

function DeckCard({ post, dir, onNext, onPrev, onChange }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-240, 240], [-8, 8]);
  const { user } = useAuth();
  const { toast, error } = useToast();
  const navigate = useNavigate();
  const [lastTap, setLastTap] = useState(0);

  const react = async (kind) => {
    if (!user) { toast('Log in to react'); navigate('/login'); return; }
    const next = post.reactions.mine === kind ? null : kind;
    try { const r = await api.post(`/posts/${post.id}/react`, { kind: next }); onChange({ ...post, reactions: r.reactions }); } catch (e) { error(e); }
  };
  const onTap = () => {
    const now = Date.now();
    if (now - lastTap < 300 && !post.reactions.mine) { react('funny'); toast('😂'); }
    setLastTap(now);
  };
  const variants = {
    enter: (d) => ({ y: d > 0 ? 120 : -120, opacity: 0, scale: 0.97 }),
    center: { x: 0, y: 0, opacity: 1, scale: 1 },
    exit: (d) => ({ y: d > 0 ? -160 : 160, opacity: 0, scale: 0.97 }),
  };
  const onDragEnd = (_, info) => {
    const { offset: o, velocity: v } = info;
    const horizontal = Math.abs(o.x) > Math.abs(o.y);
    const d = horizontal ? o.x : o.y;
    const vel = horizontal ? v.x : v.y;
    if (d < -70 || vel < -500) onNext();
    else if (d > 70 || vel > 500) onPrev();
  };
  const cover = post.contentWarning && user?.sensitiveBlur !== false && !post.isMine;

  return (
    <motion.article className="deck-card" style={{ x, y, rotate }} custom={dir} variants={variants} initial="enter" animate="center" exit="exit"
      transition={{ type: 'spring', stiffness: 340, damping: 34 }} drag dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }} dragElastic={0.6}
      onDragEnd={onDragEnd} onClick={onTap} aria-label={post.title || 'Story'}>
      <header className="post-head">
        <Avatar user={post.author} size={38} />
        <div className="post-author grow"><span className="name"><UserName user={post.author} />{post.isDemo && !post.author?.isDemo && <span className="badge-demo">Demo</span>}</span><PostMeta post={post} /></div>
      </header>
      <div className="deck-body">
        {cover ? (
          <div className="cw-cover"><Icon name="eyeOff" /><b>Sensitive topic</b><Link className="btn btn-soft btn-sm" to={`/p/${post.id}`}>Open post</Link></div>
        ) : (
          <>
            {post.title && <h2 className="deck-title">{post.title}</h2>}
            {post.body && <RichText text={post.body} className="post-body lg deck-text" />}
            {(post.body?.length > 520 || post.truncated) && <Link to={`/p/${post.id}`} className="read-more" onClick={(e) => e.stopPropagation()}>Read the whole story →</Link>}
            <ImageGrid images={post.images} />
            <Poll post={post} onChange={onChange} />
            {post.tags?.length > 0 && <div className="post-tags">{post.tags.slice(0, 4).map((t) => <Link key={t} to={`/tags/${t}`} className="tag" onClick={(e) => e.stopPropagation()}>#{t}</Link>)}</div>}
          </>
        )}
      </div>
      <footer className="deck-foot" onClick={(e) => e.stopPropagation()}>
        <div className="quick-reacts" role="group" aria-label="React">
          {REACTIONS.map((r) => (
            <button key={r.key} type="button" className={`qr ${post.reactions.mine === r.key ? 'on' : ''}`} onClick={() => react(r.key)} aria-pressed={post.reactions.mine === r.key} aria-label={r.label} title={r.label}>
              <span className="em">{r.emoji}</span><span className="n">{compact(post.reactions.counts[r.key] || 0)}</span>
            </button>
          ))}
        </div>
        <div className="row gap-4">
          <Link to={`/p/${post.id}#comments`} className="act" aria-label="Comments"><Icon name="comment" size={19} />{post.commentsCount ? compact(post.commentsCount) : ''}</Link>
          <button className="act" onClick={() => sharePost(post, toast)} aria-label="Share"><Icon name="share" size={19} /></button>
        </div>
      </footer>
    </motion.article>
  );
}
