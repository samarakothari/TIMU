import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Empty, PageLoading } from '../components/ui';
import SwipeDeck, { staticFeed } from '../components/SwipeDeck';
import PostCard from '../components/PostCard';
import { api } from '../api/client';
import { compact } from '../lib/format';

// The original TIMU "Hall of Chaos": the stories with the most reactions win.
// Every reaction a post receives is one point.
const RANKS = [
  { label: 'Champion', medal: '🥇' },
  { label: 'Runner-up', medal: '🥈' },
  { label: 'Bronze', medal: '🥉' },
];
const rankOf = (i) => RANKS[i] || { label: 'Contestant', medal: null };

export default function Leaderboard() {
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => { api.get('/leaderboard').then((d) => setItems(d.items)).catch(() => setFailed(true)); }, []);

  return (
    <main className="main-col deck-page">
      <header className="page-head pad-x">
        <div className="eyebrow">Leaderboard</div>
        <h1 className="h-page">🏆 Hall of Chaos</h1>
        <div className="lb-subtitle">Oops, upgraded</div>
        <p className="muted mt-8">The ten “Today I messed up” stories with the most reactions, one at a time. Every reaction is one point. <Link to="/timus" className="bold" style={{ color: 'var(--accent)' }}>See all TIMUs →</Link></p>
      </header>

      <div className="pad-x">
        {failed ? <Empty emoji="😵" title="Couldn’t load the leaderboard">Please try again in a moment.</Empty>
          : !items ? <PageLoading />
          : (
            <SwipeDeck noun="story" feed={staticFeed(items, setItems)} empty={<Empty emoji="🏆" title="No contenders yet">TIMUs appear here once they get reactions.</Empty>}
              renderItem={(p, { onChange, onRemove, index }) => {
                const r = rankOf(index);
                return (
                  <div className={`lb-slide rank-${index + 1}`}>
                    <div className="lb-rankbar">
                      <span className="lb-medal">{r.medal || `#${index + 1}`}</span>
                      <span className="grow"><b>{r.label}</b><span className="muted"> · rank {index + 1} of {items.length}</span></span>
                      <span className="lb-pts"><b>{compact(p.reactions.total)}</b> pts</span>
                    </div>
                    <PostCard deck post={p} onChange={onChange} onRemove={onRemove} />
                  </div>
                );
              }} />
          )}
        {items?.some((p) => p.isDemo) && <p className="tiny muted mt-12" style={{ textAlign: 'center' }}>Posts marked “Demo” are fictional examples with sample reactions, added so the board isn’t empty while TIMU grows.</p>}
      </div>
    </main>
  );
}
