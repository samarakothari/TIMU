import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import PostCard from './PostCard';
import { Empty, PostSkeleton, Sentinel } from './ui';

/** Infinite list of posts driven by a useInfinite() state object. */
export default function Feed({ feed, empty, hideCommunity }) {
  const { items, setItems, loadMore, hasMore, loading, error, initial, reload } = feed;
  const replace = (p) => setItems((list) => list.map((x) => (x.id === p.id ? p : x)));
  const remove = (p) => setItems((list) => list.filter((x) => x.id !== p.id));
  if (initial && loading) return <div className="feed">{[0, 1, 2].map((i) => <PostSkeleton key={i} />)}</div>;
  if (error && !items.length) return <Empty emoji="📡" title="Couldn’t load posts" action={<button className="btn btn-soft" onClick={reload}>Try again</button>}>{error.message}</Empty>;
  if (!items.length) return empty || <Empty emoji="🌱" title="Nothing here yet">Be the first to post something.</Empty>;
  return (
    <div className="feed">
      <AnimatePresence initial={false}>
        {items.map((p, i) => (
          <motion.div key={p.id} layout="position" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, marginBottom: -12 }} transition={{ duration: 0.25, delay: Math.min(i % 12, 6) * 0.03 }}>
            <PostCard post={p} onChange={replace} onRemove={remove} hideCommunity={hideCommunity} />
          </motion.div>
        ))}
      </AnimatePresence>
      {loading && <PostSkeleton />}
      <Sentinel onVisible={loadMore} disabled={!hasMore || loading} />
      {!hasMore && items.length > 4 && <p className="muted small" style={{ textAlign: 'center', padding: '18px 0' }}>You’re all caught up ✨</p>}
    </div>
  );
}
