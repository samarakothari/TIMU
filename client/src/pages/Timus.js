import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SwipeDeck from '../components/SwipeDeck';
import Icon from '../components/Icon';
import { Empty, useInfinite, chainSources } from '../components/ui';
import { api, qs } from '../api/client';
import { TIMU_CATEGORY } from '../lib/constants';
import { CategorySwitcher } from './CategoryPage';

/** Today I Messed Up: one story at a time, swipe or tap Next for the next one. */
export function useTimuFeed(sort, seed) {
  const limit = 20;
  const c = TIMU_CATEGORY;
  const sources = sort === 'surprise'
    ? [(cursor) => api.get(`/feed${qs({ tab: 'shuffle', seed, category: c, cursor, limit })}`)]
    : sort === 'new'
    ? [(cursor) => api.get(`/feed${qs({ tab: 'latest', category: c, cursor, limit })}`)]
    : [
      (cursor) => api.get(`/feed${qs({ tab: 'trending', window: 'month', category: c, cursor, limit })}`),
      (cursor) => api.get(`/feed${qs({ tab: 'latest', category: c, cursor, limit })}`),
    ];
  return useInfinite(chainSources(sources), [sort, seed]);
}

const newSeed = () => Math.random().toString(36).slice(2, 12);

export default function Timus() {
  const [params, setParams] = useSearchParams();
  const sort = ['new', 'surprise'].includes(params.get('sort')) ? params.get('sort') : 'hot';
  const [seed, setSeed] = useState(newSeed);
  const feed = useTimuFeed(sort, seed);
  return (
    <main className="main-col deck-page">
      <CategorySwitcher current={TIMU_CATEGORY} />
      <div className="pad-x">
        <header className="cat-head" style={{ '--c': '#e11d48' }}>
          <span className="cat-em">🤦</span>
          <div className="grow" style={{ minWidth: 0 }}>
            <h1>Today I Messed Up</h1>
            <p className="muted small">What TIMU is all about. One mess-up at a time.</p>
          </div>
        </header>
        <div className="deck-toolbar">
          <div className="seg" role="tablist" aria-label="Sort TIMUs">
            <button role="tab" aria-selected={sort === 'hot'} className={sort === 'hot' ? 'on' : ''} onClick={() => setParams({}, { replace: true })}>🔥 Popular</button>
            <button role="tab" aria-selected={sort === 'new'} className={sort === 'new' ? 'on' : ''} onClick={() => setParams({ sort: 'new' }, { replace: true })}>✨ New</button>
            <button role="tab" aria-selected={sort === 'surprise'} className={sort === 'surprise' ? 'on' : ''} onClick={() => { setSeed(newSeed()); setParams({ sort: 'surprise' }, { replace: true }); }}>🎲 Surprise</button>
          </div>
          <Link to={`/create?category=${TIMU_CATEGORY}`} className="btn btn-primary btn-sm"><Icon name="plus" size={16} /> Share yours</Link>
        </div>
        <SwipeDeck key={`${sort}${seed}`} noun="TIMU" feed={feed} empty={<Empty emoji="🤦" title="No TIMUs yet" action={<Link to={`/create?category=${TIMU_CATEGORY}`} className="btn btn-primary">Share the first one</Link>} />} />
      </div>
    </main>
  );
}
