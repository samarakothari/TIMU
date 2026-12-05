import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Icon from '../components/Icon';
import SwipeDeck from '../components/SwipeDeck';
import { Tabs, Menu, MenuItem, useInfinite, chainSources } from '../components/ui';
import { api, qs } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { PURPOSES, POST_TYPES } from '../lib/constants';

const TABS = [
  { key: 'foryou', label: 'For You' },
  { key: 'following', label: 'Following' },
  { key: 'trending', label: 'Trending' },
  { key: 'latest', label: 'Latest' },
];

export default function Home() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || (user ? 'foryou' : 'trending');
  const category = params.get('category') || '';
  const purpose = params.get('purpose') || '';
  const type = params.get('type') || '';
  const [cats, setCats] = useState([]);
  const [fresh, setFresh] = useState(false);

  const set = (k, v) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };
  useEffect(() => {
    api.get('/categories').then((d) => setCats(d.categories)).catch(() => {});
  }, []);

  // Home is a one-post-at-a-time swipe deck.
  const limit = 20;
  // Endless: when this tab runs out, keep going with the best posts from everywhere.
  const sources = [(cursor) => api.get(`/feed${qs({ tab, category, purpose, type, cursor, limit })}`)];
  if (tab !== 'trending' || category) sources.push((cursor) => api.get(`/feed${qs({ tab: 'trending', window: 'all', category, purpose, type, cursor, limit })}`));
  sources.push((cursor) => api.get(`/feed${qs({ tab: 'latest', category, purpose, type, cursor, limit })}`));
  const feed = useInfinite(chainSources(sources), [tab, category, purpose, type]);

  // Gentle "new posts" pill instead of auto-inserting content.
  useEffect(() => {
    setFresh(false);
    const t = setInterval(async () => {
      if (document.hidden || !feed.items.length) return;
      try {
        const d = await api.get(`/feed${qs({ tab: 'latest', category, limit: 1 })}`);
        const newest = feed.items.reduce((m, p) => (p.createdAt > m ? p.createdAt : m), '');
        if (d.items[0] && d.items[0].createdAt > newest && !feed.items.some((p) => p.id === d.items[0].id)) setFresh(true);
      } catch { /* ignore */ }
    }, 75000);
    return () => clearInterval(t);
  }, [feed.items, category]);

  const refresh = () => { setFresh(false); window.scrollTo({ top: 0, behavior: 'smooth' }); feed.reload(); };
  const activePurpose = PURPOSES.find((p) => p.key === purpose);
  const activeCat = cats.find((c) => c.slug === category);
  const activeType = POST_TYPES.find((p) => p.key === type);

  return (
    <main className="main-col">
      <div className="sticky-head feed-head pad-x">
        <Tabs tabs={TABS} value={tab} onChange={(k) => set('tab', k)} layoutId="hometab" />
        <div className="feed-toolbar">
          <div className="grow row gap-8" style={{ minWidth: 0 }}>
            {activeCat ? (
              <>
                <button className="chip sm active" style={{ background: activeCat.color, borderColor: activeCat.color, color: '#fff' }} onClick={() => set('category', '')}>{activeCat.emoji} {activeCat.name} <Icon name="x" size={13} /></button>
                <Link to={`/c/${activeCat.slug}`} className="tiny bold muted truncate">Open space →</Link>
              </>
            ) : <span className="small muted bold">All spaces</span>}
          </div>
          <Menu width={240} trigger={<button className={`icon-btn sm ${purpose || type ? 'on' : ''}`} aria-label="Filter" style={purpose || type ? { color: 'var(--fuchsia)' } : undefined}><Icon name="filter" size={18} /></button>}>
            <div className="eyebrow" style={{ padding: '8px 12px 4px' }}>Purpose</div>
            <MenuItem onClick={() => set('purpose', '')}>{!purpose ? '✓ ' : ''}Any purpose</MenuItem>
            {PURPOSES.map((p) => <MenuItem key={p.key} onClick={() => set('purpose', p.key)}>{purpose === p.key ? '✓ ' : ''}{p.emoji} {p.label}</MenuItem>)}
            <div className="eyebrow" style={{ padding: '8px 12px 4px' }}>Post type</div>
            <MenuItem onClick={() => set('type', '')}>{!type ? '✓ ' : ''}Any type</MenuItem>
            {POST_TYPES.map((p) => <MenuItem key={p.key} onClick={() => set('type', p.key)}>{type === p.key ? '✓ ' : ''}{p.emoji} {p.label}</MenuItem>)}
          </Menu>
          <button className="icon-btn sm" onClick={refresh} aria-label="Refresh feed"><Icon name="refresh" size={18} /></button>
        </div>
      </div>

      <AnimatePresence>{fresh && <motion.button className="new-posts-pill" onClick={refresh} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><Icon name="up" size={16} /> New posts</motion.button>}</AnimatePresence>

      <div className="cat-bubbles pad-x" role="list" aria-label="Spaces">
        <button role="listitem" className={`cat-bubble ${!category ? 'active' : ''}`} onClick={() => set('category', '')} style={{ '--c': '#d946ef' }}>
          <span className="ring"><span className="disc all">✨</span></span><span className="nm">For you</span>
        </button>
        {cats.map((c) => (
          <button role="listitem" key={c.slug} className={`cat-bubble ${category === c.slug ? 'active' : ''}`} onClick={() => set('category', category === c.slug ? '' : c.slug)} style={{ '--c': c.color }}>
            <span className="ring"><span className="disc">{c.emoji}</span></span><span className="nm">{c.name}</span>
            {c.postsThisWeek > 0 && <span className="hot" aria-label={`${c.postsThisWeek} new this week`}>{c.postsThisWeek > 9 ? '9+' : c.postsThisWeek}</span>}
          </button>
        ))}
      </div>

      <div className="pad-x" style={{ paddingTop: 4 }}>
        {(activePurpose || activeType) && (
          <div className="row gap-8 mb-12 wrap">
            {activePurpose && <button className="chip sm active" onClick={() => set('purpose', '')}>{activePurpose.emoji} {activePurpose.label} <Icon name="x" size={14} /></button>}
            {activeType && <button className="chip sm active" onClick={() => set('type', '')}>{activeType.emoji} {activeType.label} <Icon name="x" size={14} /></button>}
          </div>
        )}
        <SwipeDeck feed={feed} />
      </div>
    </main>
  );
}
