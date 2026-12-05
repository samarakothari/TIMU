import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Avatar, UserName, Empty, PageLoading } from '../components/ui';
import { api, qs } from '../api/client';
import { REACTIONS } from '../lib/constants';
import { compact, fullDate } from '../lib/format';

// The original TIMU "Hall of Chaos": the stories with the most reactions win.
// Every reaction a post receives is one point.
const RANKS = [
  { label: 'Champion', medal: '🥇' },
  { label: 'Runner-up', medal: '🥈' },
  { label: 'Bronze', medal: '🥉' },
];
const rankOf = (i) => RANKS[i] || { label: 'Contestant', medal: null };

export default function Leaderboard() {
  const [params, setParams] = useSearchParams();
  const category = params.get('category') || '';
  const [cats, setCats] = useState([]);
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => { api.get('/categories').then((d) => setCats(d.categories)).catch(() => {}); }, []);
  useEffect(() => {
    setItems(null); setFailed(false);
    api.get(`/leaderboard${qs({ category: category || undefined })}`).then((d) => setItems(d.items)).catch(() => setFailed(true));
  }, [category]);

  const pick = (slug) => { const p = new URLSearchParams(params); if (slug) p.set('category', slug); else p.delete('category'); setParams(p, { replace: true }); };
  const total = (items || []).reduce((n, p) => n + (p.reactions?.total || 0), 0);

  return (
    <main className="main-col">
      <header className="page-head pad-x">
        <div className="eyebrow">Leaderboard</div>
        <h1 className="h-page">🏆 Hall of Chaos</h1>
        <div className="lb-subtitle">Oops, upgraded</div>
        <p className="muted mt-8">The ten stories with the most reactions. Every reaction is one point.</p>
      </header>

      <div className="chips pad-x lb-filter" role="tablist" aria-label="Filter by category">
        <button role="tab" aria-selected={!category} className={`chip sm ${!category ? 'active' : ''}`} onClick={() => pick('')}>All categories</button>
        {cats.map((c) => (
          <button role="tab" aria-selected={category === c.slug} key={c.slug} className={`chip sm ${category === c.slug ? 'active' : ''}`} onClick={() => pick(c.slug)}>{c.emoji} {c.name}</button>
        ))}
      </div>

      {failed ? <Empty emoji="😵" title="Couldn’t load the leaderboard">Please try again in a moment.</Empty>
        : !items ? <PageLoading />
        : !items.length ? <Empty emoji="🏆" title="No contenders yet">Posts appear here once they get reactions.</Empty>
        : (
          <div className="pad-x stack gap-12">
            <div className="lb-summary">
              <div><b>{compact(total)}</b><span>reactions across the top {items.length}</span></div>
              <div><b>{compact(items[0].reactions.total)}</b><span>points for the champion</span></div>
            </div>
            <ol className="lb-list">
              {items.map((p, i) => {
                const r = rankOf(i);
                return (
                  <li key={p.id}>
                    <Link to={`/p/${p.id}`} className={`lb-row ${i < 3 ? `top top-${i + 1}` : ''}`}>
                      <div className="lb-rank" aria-label={`Rank ${i + 1}`}>{r.medal || <span>{i + 1}</span>}</div>
                      <div className="lb-main">
                        <div className="lb-meta">
                          <span className="lb-label">{r.label}</span>
                          <span className="row gap-6 truncate"><Avatar user={p.author} size={20} /><UserName user={p.author} link={false} /></span>
                          {p.isDemo && !p.author?.isDemo && <span className="badge-demo">Demo</span>}
                          <time className="muted" dateTime={p.createdAt}>· {fullDate(p.createdAt)}</time>
                        </div>
                        {p.title && <h3 className="lb-title">{p.title}</h3>}
                        {p.body && <p className="lb-body">{p.body}</p>}
                        <div className="lb-reacts">
                          {p.category && <span className="cat-dot" style={{ '--c': p.category.color }}>{p.category.emoji} {p.category.name}</span>}
                          {REACTIONS.filter((x) => p.reactions.counts[x.key] > 0).map((x) => (
                            <span key={x.key} title={x.label}>{x.emoji} {compact(p.reactions.counts[x.key])}</span>
                          ))}
                        </div>
                      </div>
                      <div className="lb-points"><b>{compact(p.reactions.total)}</b><span>pts</span></div>
                    </Link>
                  </li>
                );
              })}
            </ol>
            {items.some((p) => p.isDemo) && <p className="tiny muted" style={{ textAlign: 'center' }}>Posts marked “Demo” are fictional examples with sample reactions, added so the board isn’t empty while TIMU grows.</p>}
          </div>
        )}
    </main>
  );
}
