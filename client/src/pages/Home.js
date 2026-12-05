import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SwipeDeck from '../components/SwipeDeck';
import Icon from '../components/Icon';
import { useInfinite, chainSources } from '../components/ui';
import { api, qs } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { TIMU_CATEGORY } from '../lib/constants';
import { useTimuFeed } from './Timus';

/**
 * Home: one story at a time. TIMUs first (what the app is about); "Everything"
 * shows the best of every category. Swipe, scroll or use the arrow keys.
 */
export default function Home() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const mode = params.get('view') === 'all' ? 'all' : 'timus';
  return (
    <main className="main-col timus-page">
      <div className="timus-head pad-x">
        <div className="seg" role="tablist" aria-label="What to show">
          <button role="tab" aria-selected={mode === 'timus'} className={mode === 'timus' ? 'on' : ''} onClick={() => setParams({}, { replace: true })}>🤦 TIMUs</button>
          <button role="tab" aria-selected={mode === 'all'} className={mode === 'all' ? 'on' : ''} onClick={() => setParams({ view: 'all' }, { replace: true })}>Everything</button>
        </div>
        {user && <Link to={`/create?category=${TIMU_CATEGORY}`} className="btn btn-primary btn-sm"><Icon name="plus" size={16} /> Post</Link>}
      </div>
      <div className="pad-x">{mode === 'timus' ? <TimuDeck /> : <AllDeck />}</div>
    </main>
  );
}

function TimuDeck() {
  const feed = useTimuFeed('hot');
  return <SwipeDeck feed={feed} full />;
}

function AllDeck() {
  const limit = 20;
  const feed = useInfinite(chainSources([
    (cursor) => api.get(`/feed${qs({ tab: 'foryou', cursor, limit })}`),
    (cursor) => api.get(`/feed${qs({ tab: 'trending', window: 'all', cursor, limit })}`),
    (cursor) => api.get(`/feed${qs({ tab: 'latest', cursor, limit })}`),
  ]), []);
  return <SwipeDeck feed={feed} full />;
}
