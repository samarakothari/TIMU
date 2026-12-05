import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion';
import Icon from './Icon';
import { Avatar, UserName, RichText, Empty, Spinner } from './ui';
import { PostMeta, Poll, ImageGrid, sharePost } from './PostCard';
import { ReactionButton } from './Reactions';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PURPOSE_MAP } from '../lib/constants';
import { compact } from '../lib/format';

/**
 * Card-by-card swipe mode. Swipe left (or ←) for the next post, right (or →)
 * to go back. Double-tap reacts “Relatable”.
 */
export default function SwipeDeck({ feed }) {
  const { items, setItems, loadMore, hasMore, loading, initial } = feed;
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const post = items[index];

  useEffect(() => { if (index >= items.length - 3 && hasMore && !loading) loadMore(); }, [index, items.length, hasMore, loading, loadMore]);
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      if (e.key === 'ArrowRight' || e.key === 'j') next();
      if (e.key === 'ArrowLeft' || e.key === 'k') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const next = () => { if (index < items.length - 1) { setDir(1); setIndex((i) => i + 1); } };
  const prev = () => { if (index > 0) { setDir(-1); setIndex((i) => i - 1); } };
  const replace = (p) => setItems((list) => list.map((x) => (x.id === p.id ? p : x)));

  if (initial && loading) return <div className="deck"><div className="deck-card" style={{ display: 'grid', placeItems: 'center' }}><Spinner /></div></div>;
  if (!post) return <Empty emoji="🃏" title="No cards to swipe">Try another feed or category.</Empty>;

  return (
    <div>
      <div className="deck">
        {items[index + 1] && <div className="deck-card" style={{ transform: 'scale(.95) translateY(14px)', opacity: 0.6 }} aria-hidden="true" />}
        <AnimatePresence initial={false} custom={dir}>
          <DeckCard key={post.id} post={post} dir={dir} onNext={next} onPrev={prev} onChange={replace} />
        </AnimatePresence>
      </div>
      <div className="deck-controls">
        <button className="round" onClick={prev} disabled={index === 0} aria-label="Previous post"><Icon name="left" /></button>
        <Link to={`/p/${post.id}#comments`} className="round big" aria-label="Open discussion"><Icon name="comment" /></Link>
        <button className="round" onClick={next} disabled={index >= items.length - 1 && !hasMore} aria-label="Next post"><Icon name="right" /></button>
      </div>
      <p className="deck-hint">{index + 1} of {items.length}{hasMore ? '+' : ''} · swipe or use ← → · double-tap to react</p>
    </div>
  );
}

function DeckCard({ post, dir, onNext, onPrev, onChange }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 240], [-10, 10]);
  const { user } = useAuth();
  const { toast, error } = useToast();
  const navigate = useNavigate();
  const purpose = PURPOSE_MAP[post.purpose];
  const [lastTap, setLastTap] = useState(0);

  const react = async (kind) => {
    if (!user) { navigate('/login'); return; }
    try { const r = await api.post(`/posts/${post.id}/react`, { kind }); onChange({ ...post, reactions: r.reactions }); } catch (e) { error(e); }
  };
  const onTap = () => {
    const now = Date.now();
    if (now - lastTap < 300 && !post.reactions.mine) { react('relatable'); toast('🫶 Relatable'); }
    setLastTap(now);
  };
  const variants = {
    enter: (d) => ({ x: d > 0 ? 300 : -300, opacity: 0, scale: 0.96 }),
    center: { x: 0, opacity: 1, scale: 1 },
    exit: (d) => ({ x: d > 0 ? -340 : 340, opacity: 0, rotate: d > 0 ? -8 : 8 }),
  };
  return (
    <motion.div className="deck-card" style={{ x, rotate, '--c': post.category?.color || post.community?.color }} custom={dir} variants={variants} initial="enter" animate="center" exit="exit"
      transition={{ type: 'spring', stiffness: 320, damping: 32 }} drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.7}
      onDragEnd={(_, info) => { if (info.offset.x < -90 || info.velocity.x < -500) onNext(); else if (info.offset.x > 90 || info.velocity.x > 500) onPrev(); }}
      onClick={onTap}>
      <div className="bg-glow" />
      <div className="post-head" style={{ position: 'relative' }}>
        <Avatar user={post.author} size={44} />
        <div className="post-author grow"><span className="name"><UserName user={post.author} /></span><PostMeta post={post} /></div>
      </div>
      <div className="post-labels">{purpose && <span className="purpose-pill">{purpose.emoji} {purpose.label}</span>}</div>
      <div className="deck-scroll" style={{ position: 'relative' }}>
        {post.contentWarning && user?.sensitiveBlur !== false && !post.isMine ? (
          <div className="cw-cover"><Icon name="eyeOff" /><b>Sensitive topic</b><Link className="btn btn-soft btn-sm" to={`/p/${post.id}`}>Open post</Link></div>
        ) : (
          <>
            {post.title && <h2 className="post-title" style={{ fontSize: 24 }}>{post.title}</h2>}
            {post.body && <RichText text={post.body} className="post-body lg" />}
            <ImageGrid images={post.images} />
            <Poll post={post} onChange={onChange} />
          </>
        )}
      </div>
      <div className="post-actions" style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()} onPointerDownCapture={(e) => e.stopPropagation()}>
        <ReactionButton reactions={post.reactions} onReact={react} />
        <Link to={`/p/${post.id}#comments`} className="act"><Icon name="comment" size={19} />{compact(post.commentsCount) || 'Reply'}</Link>
        <button className="act" onClick={() => sharePost(post, toast)} aria-label="Share"><Icon name="share" size={19} /></button>
      </div>
    </motion.div>
  );
}
