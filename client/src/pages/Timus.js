import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SwipeDeck from '../components/SwipeDeck';
import Icon from '../components/Icon';
import { useInfinite, chainSources } from '../components/ui';
import { api, qs } from '../api/client';
import { TIMU_CATEGORY } from '../lib/constants';

/** Today I Messed Up — one story at a time, swipe or scroll to the next. */
export function useTimuFeed(sort) {
  const limit = 20;
  const c = TIMU_CATEGORY;
  const sources = sort === 'new'
    ? [(cursor) => api.get(`/feed${qs({ tab: 'latest', category: c, cursor, limit })}`)]
    : [
      (cursor) => api.get(`/feed${qs({ tab: 'trending', window: 'month', category: c, cursor, limit })}`),
      (cursor) => api.get(`/feed${qs({ tab: 'latest', category: c, cursor, limit })}`),
    ];
  return useInfinite(chainSources(sources), [sort]);
}

export default function Timus() {
  const [params, setParams] = useSearchParams();
  const sort = params.get('sort') === 'new' ? 'new' : 'hot';
  const feed = useTimuFeed(sort);
  return (
    <main className="main-col timus-page">
      <div className="timus-head pad-x">
        <div className="seg" role="tablist" aria-label="Sort TIMUs">
          <button role="tab" aria-selected={sort === 'hot'} className={sort === 'hot' ? 'on' : ''} onClick={() => setParams({}, { replace: true })}>🔥 Hot</button>
          <button role="tab" aria-selected={sort === 'new'} className={sort === 'new' ? 'on' : ''} onClick={() => setParams({ sort: 'new' }, { replace: true })}>✨ New</button>
        </div>
        <Link to={`/create?category=${TIMU_CATEGORY}`} className="btn btn-primary btn-sm"><Icon name="plus" size={16} /> Share your TIMU</Link>
      </div>
      <div className="pad-x"><SwipeDeck key={sort} feed={feed} full /></div>
    </main>
  );
}
