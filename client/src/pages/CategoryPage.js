import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon';
import Feed from '../components/Feed';
import SwipeDeck, { staticFeed } from '../components/SwipeDeck';
import { Empty, PageLoading, useInfinite, chainSources } from '../components/ui';
import { api, qs } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { compact } from '../lib/format';
import { TIMU_CATEGORY } from '../lib/constants';

/** Hook: the list of regular categories (Advice Corner is its own section). */
export function useCategories() {
  const [cats, setCats] = useState(null);
  useEffect(() => { api.get('/categories').then((d) => setCats(d.categories)).catch(() => setCats([])); }, []);
  return cats;
}

/** Horizontal strip to jump between categories; the current one is highlighted. */
export function CategorySwitcher({ current }) {
  const cats = useCategories();
  const ref = useRef(null);
  useEffect(() => { ref.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [cats, current]);
  if (!cats) return <div className="cat-strip" />;
  return (
    <nav className="cat-strip" ref={ref} aria-label="Categories">
      {cats.map((c) => (
        <Link key={c.slug} to={c.slug === TIMU_CATEGORY ? '/timus' : `/c/${c.slug}`} className={`cat-chip ${c.slug === current ? 'on' : ''}`} style={{ '--c': c.color }} aria-current={c.slug === current ? 'page' : undefined}>
          <span>{c.emoji}</span>{c.name}
        </Link>
      ))}
    </nav>
  );
}

/** One category, one post at a time. Switching category starts at its first post. */
export function CategoryPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { error } = useToast();
  const [params, setParams] = useSearchParams();
  const tab = params.get('sort') === 'latest' ? 'latest' : 'trending';
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { setData(null); setErr(null); api.get(`/categories/${slug}`).then(setData).catch(setErr); }, [slug]);
  const feed = useInfinite(chainSources(tab === 'latest'
    ? [(cursor) => api.get(`/feed${qs({ tab: 'latest', category: slug, cursor, limit: 20 })}`)]
    : [(cursor) => api.get(`/feed${qs({ tab: 'trending', category: slug, cursor, limit: 20, window: 'month' })}`),
      (cursor) => api.get(`/feed${qs({ tab: 'latest', category: slug, cursor, limit: 20 })}`)]), [slug, tab]);

  const follow = async () => {
    if (!user) return error('Log in to follow categories.');
    const next = !data.category.following;
    setData((d) => ({ ...d, category: { ...d.category, following: next } }));
    try { await api.post(`/categories/${slug}/follow`, { follow: next }); } catch (e) { error(e); }
  };
  if (slug === 'advice-corner') return <Navigate to="/advice" replace />;
  if (err) return <main className="main-col"><CategorySwitcher current={slug} /><Empty emoji="🧭" title="Category not found" /></main>;
  const c = data?.category;
  return (
    <main className="main-col deck-page">
      <CategorySwitcher current={slug} />
      <div className="pad-x">
        {c ? (
          <header className="cat-head" style={{ '--c': c.color }}>
            <span className="cat-em">{c.emoji}</span>
            <div className="grow" style={{ minWidth: 0 }}>
              <h1>{c.name}</h1>
              <p className="muted small clamp-2">{c.description}</p>
            </div>
            <button className={`btn btn-sm ${c.following ? 'btn-soft' : 'btn-outline'}`} onClick={follow}>{c.following ? <><Icon name="check" size={15} /> Following</> : 'Follow'}</button>
          </header>
        ) : <div className="cat-head" />}
        <div className="deck-toolbar">
          <div className="seg" role="tablist" aria-label="Sort posts">
            <button role="tab" aria-selected={tab === 'trending'} className={tab === 'trending' ? 'on' : ''} onClick={() => setParams({}, { replace: true })}>🔥 Popular</button>
            <button role="tab" aria-selected={tab === 'latest'} className={tab === 'latest' ? 'on' : ''} onClick={() => setParams({ sort: 'latest' }, { replace: true })}>✨ New</button>
          </div>
          <Link to={`/create?category=${slug}`} className="btn btn-primary btn-sm"><Icon name="plus" size={16} /> Post here</Link>
        </div>
        {c?.sensitive && <div className="notice info mb-12"><Icon name="shield" size={18} /><span>{c.name} is a gentle space. Be kind, don’t judge, and remember support is always available. <Link to="/guidelines" className="bold">Guidelines</Link></span></div>}
        <SwipeDeck key={`${slug}:${tab}`} feed={feed} empty={<Empty emoji={c?.emoji || '🌱'} title="No posts here yet" action={<Link to={`/create?category=${slug}`} className="btn btn-primary">Start one</Link>} />} />
      </div>
    </main>
  );
}

export function TagPage() {
  const { tag } = useParams();
  const { user } = useAuth();
  const { error } = useToast();
  const [info, setInfo] = useState(null);
  const [tab, setTab] = useState('trending');
  useEffect(() => { api.get(`/tags/${encodeURIComponent(tag)}`).then(setInfo).catch(() => setInfo({ tag, posts: 0, following: false })); }, [tag]);
  const feed = useInfinite((cursor) => api.get(`/feed${qs({ tab, tag, cursor, window: 'all' })}`), [tag, tab]);
  const follow = async () => {
    if (!user) return error('Log in to follow tags.');
    const next = !info.following;
    setInfo((i) => ({ ...i, following: next }));
    try { await api.post(`/tags/${encodeURIComponent(tag)}/follow`, { follow: next }); } catch (e) { error(e); }
  };
  return (
    <main className="main-col deck-page">
      <div className="pad-x">
        <header className="cat-head tag-head">
          <span className="cat-em">#</span>
          <div className="grow" style={{ minWidth: 0 }}><h1 className="truncate">#{tag}</h1><p className="small muted">{info ? `${compact(info.posts)} posts` : ' '}</p></div>
          {info && <button className={`btn btn-sm ${info.following ? 'btn-soft' : 'btn-outline'}`} onClick={follow}>{info.following ? 'Following' : 'Follow'}</button>}
        </header>
        <div className="deck-toolbar">
          <div className="seg" role="tablist" aria-label="Sort posts">
            <button role="tab" aria-selected={tab === 'trending'} className={tab === 'trending' ? 'on' : ''} onClick={() => setTab('trending')}>🔥 Popular</button>
            <button role="tab" aria-selected={tab === 'latest'} className={tab === 'latest' ? 'on' : ''} onClick={() => setTab('latest')}>✨ New</button>
          </div>
        </div>
        <Feed feed={feed} empty={<Empty emoji="#️⃣" title={`No posts with #${tag} yet`} />} />
      </div>
    </main>
  );
}

export function PromptPage() {
  const { id } = useParams();
  const [items, setItems] = useState(null);
  const [prompt, setPrompt] = useState(null);
  useEffect(() => {
    api.get(`/prompts/${id}/answers`).then((d) => setItems(d.items)).catch(() => setItems([]));
    api.get('/prompts/today').then((d) => setPrompt(d.prompt)).catch(() => {});
  }, [id]);
  const isToday = prompt && String(prompt.id) === id;
  return (
    <main className="main-col">
      <div className="prompt-card flush-mobile">
        <div className="eyebrow">{isToday ? 'Today’s prompt' : 'Daily prompt'}</div>
        <h3>{isToday ? prompt.text : 'Answers'}</h3>
        {isToday && !prompt.answered && <Link to={`/create?prompt=${id}`} className="btn btn-sm">Add your answer</Link>}
      </div>
      <div className="pad-x mt-12">
        {!items ? <PageLoading /> : items.length ? <Feed feed={staticFeed(items, setItems)} /> : <Empty emoji="🌤️" title="No answers yet">Be the first to answer.</Empty>}
      </div>
    </main>
  );
}

export function Highlights() {
  const [d, setD] = useState(null);
  const [items, setItems] = useState([]);
  useEffect(() => {
    api.get('/highlights/weekly').then((x) => {
      setD(x);
      const seen = new Set();
      setItems([...(x.helpful || []), ...(x.laughs || []), ...(x.discussions || [])].filter((p) => !seen.has(p.id) && seen.add(p.id)));
    }).catch(() => setD({}));
  }, []);
  if (!d) return <main className="main-col"><PageLoading /></main>;
  return (
    <main className="main-col deck-page">
      <div className="pad-x">
        <h1 className="h-page mt-8">Weekly highlights</h1>
        <p className="muted mt-4 mb-16">Posts people found helpful, funny and worth talking about this week, one at a time.</p>
        {items.length ? <Feed feed={staticFeed(items, setItems)} /> : <Empty emoji="🌤️" title="Highlights appear as the week goes on" />}
      </div>
    </main>
  );
}
