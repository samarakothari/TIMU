import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon';
import Feed from '../components/Feed';
import { Tabs, Empty, PageLoading, useInfinite } from '../components/ui';
import { api, qs } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { compact, plural } from '../lib/format';
import { PURPOSES } from '../lib/constants';

export function CategoryPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { error } = useToast();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'trending';
  const tag = params.get('tag') || '';
  const purpose = params.get('purpose') || '';
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [tagQ, setTagQ] = useState('');
  useEffect(() => { setData(null); api.get(`/categories/${slug}`).then(setData).catch(setErr); }, [slug]);
  const feed = useInfinite((cursor) => api.get(`/feed${qs({ tab, category: slug, tag, purpose, cursor, window: tab === 'trending' ? 'month' : undefined })}`), [slug, tab, tag, purpose]);
  const set = (k, v) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };

  const follow = async () => {
    if (!user) return error('Log in to follow categories.');
    const next = !data.category.following;
    setData((d) => ({ ...d, category: { ...d.category, following: next, followers: d.category.followers + (next ? 1 : -1) } }));
    try { await api.post(`/categories/${slug}/follow`, { follow: next }); } catch (e) { error(e); }
  };
  if (err) return <main className="main-col"><Empty emoji="🧭" title="Category not found" /></main>;
  if (!data) return <main className="main-col"><PageLoading /></main>;
  const c = data.category;
  const filters = [...new Set([...(tag ? [tag] : []), ...(c.filters || []), ...data.topTags.map((t) => t.tag)])].slice(0, 11);
  const applyTag = (e) => {
    e.preventDefault();
    const t = tagQ.trim().replace(/^#/, '').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 30);
    if (t) { set('tag', t); setTagQ(''); }
  };
  return (
    <main className="main-col">
      <div className="card card-pad flush-mobile" style={{ '--c': c.color, position: 'relative', overflow: 'hidden' }}>
        <div className="cat-tile" style={{ position: 'absolute', inset: 0, border: 0, borderRadius: 0, '--c': c.color }} aria-hidden="true" />
        <div style={{ position: 'relative' }}>
          <div className="row between gap-12">
            <span style={{ fontSize: 46 }}>{c.emoji}</span>
            <div className="row gap-8">
              <Link to={`/create?category=${c.slug}`} className="btn btn-outline btn-sm"><Icon name="plus" size={16} /> Post here</Link>
              <button className={`btn btn-sm ${c.following ? 'btn-soft' : 'btn-dark'}`} onClick={follow}>{c.following ? <><Icon name="check" size={16} /> Following</> : 'Follow'}</button>
            </div>
          </div>
          <h1 className="h-page mt-8">{c.name}</h1>
          <p className="muted mt-4">{c.description}</p>
          <p className="small muted mt-8">{plural(c.followers, 'follower')} · {plural(c.postsThisWeek, 'post')} this week</p>
        </div>
      </div>
      <div className="sticky-head pad-x mt-8">
        <Tabs tabs={[{ key: 'trending', label: 'Trending' }, { key: 'latest', label: 'Latest' }, { key: 'foryou', label: 'Top for you' }]} value={tab} onChange={(k) => set('tab', k)} layoutId="cattab" />
        <div className="chips" style={{ padding: '10px 0' }}>
          <form className="tag-filter" onSubmit={applyTag} role="search">
            <span className="muted bold">#</span>
            <input value={tagQ} onChange={(e) => setTagQ(e.target.value)} placeholder={`Filter ${c.name} by hashtag`} aria-label={`Filter ${c.name} by hashtag`} maxLength={30} />
            <button className="icon-btn" style={{ width: 28, height: 28 }} aria-label="Apply hashtag filter"><Icon name="search" size={15} /></button>
          </form>
          <button className={`chip sm ${!tag && !purpose ? 'active' : ''}`} onClick={() => { const p = new URLSearchParams(params); p.delete('tag'); p.delete('purpose'); setParams(p, { replace: true }); }}>All</button>
          {filters.map((t) => <button key={t} className={`chip sm ${tag === t ? 'active' : ''}`} onClick={() => set('tag', tag === t ? '' : t)}>#{t}</button>)}
          {PURPOSES.map((p) => <button key={p.key} className={`chip sm ${purpose === p.key ? 'active' : ''}`} onClick={() => set('purpose', purpose === p.key ? '' : p.key)}>{p.emoji} {p.label}</button>)}
        </div>
      </div>
      <div className="pad-x mt-8">
        {c.sensitive && <div className="notice info mb-12"><Icon name="shield" size={18} /><span>{c.name} is a gentle space. Be kind, don’t judge, and remember support is always available. <Link to="/guidelines" className="bold">Guidelines</Link></span></div>}
        <Feed feed={feed} empty={<Empty emoji={c.emoji} title={tag ? `No #${tag} posts in ${c.name} yet` : 'No posts here yet'} action={<Link to={`/create?category=${c.slug}`} className="btn btn-primary">Start one</Link>} />} />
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
    <main className="main-col">
      <div className="card card-pad flush-mobile row between gap-12">
        <div><div className="eyebrow">Hashtag</div><h1 className="h-page grad-text">#{tag}</h1><p className="small muted">{info ? `${compact(info.posts)} posts` : ' '}</p></div>
        {info && <button className={`btn ${info.following ? 'btn-soft' : 'btn-dark'}`} onClick={follow}>{info.following ? 'Following' : 'Follow tag'}</button>}
      </div>
      <div className="sticky-head pad-x mt-8"><Tabs tabs={[{ key: 'trending', label: 'Top' }, { key: 'latest', label: 'Latest' }]} value={tab} onChange={setTab} layoutId="tagtab" /></div>
      <div className="pad-x mt-12"><Feed feed={feed} empty={<Empty emoji="#️⃣" title={`No posts with #${tag} yet`} />} /></div>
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
        {!items ? <PageLoading /> : items.length ? <Feed feed={{ items, setItems, loadMore: () => {}, hasMore: false, loading: false, initial: false }} /> : <Empty emoji="🌤️" title="No answers yet">Be the first to answer.</Empty>}
      </div>
    </main>
  );
}

export function Highlights() {
  const [d, setD] = useState(null);
  useEffect(() => { api.get('/highlights/weekly').then(setD).catch(() => setD({})); }, []);
  if (!d) return <main className="main-col"><PageLoading /></main>;
  const Section = ({ title, emoji, items }) => items?.length ? (
    <section className="mt-24">
      <h2 className="h-sec mb-12">{emoji} {title}</h2>
      <Feed feed={{ items, setItems: () => {}, loadMore: () => {}, hasMore: false, loading: false, initial: false }} />
    </section>
  ) : null;
  return (
    <main className="main-col">
      <div className="pad-x">
        <div className="eyebrow mt-8">This week on TIMU</div>
        <h1 className="h-page mt-4">Weekly highlights</h1>
        <p className="muted mt-4">Conversations the community found helpful, funny and worth talking about — no rankings of people, just good moments.</p>
        {d.activeCommunities?.length > 0 && (
          <div className="row gap-8 wrap mt-16">{d.activeCommunities.map((c) => <Link key={c.slug} to={`/communities/${c.slug}`} className="chip">{c.emoji} {c.name}</Link>)}</div>
        )}
        {d.helpfulComments?.length > 0 && (
          <section className="mt-24">
            <h2 className="h-sec mb-12">💡 Helpful voices</h2>
            <div className="stack gap-8">{d.helpfulComments.map((c) => (
              <Link key={c.id} to={`/p/${c.postId}#c-${c.id}`} className="card card-pad"><p className="clamp-3">“{c.body}”</p><p className="tiny muted mt-8">on {c.postTitle || 'a post'}</p></Link>
            ))}</div>
          </section>
        )}
        <Section title="Advice that helped" emoji="🧭" items={d.helpful} />
        <Section title="Made us laugh" emoji="😂" items={d.laughs} />
        <Section title="Big discussions" emoji="💬" items={d.discussions} />
        {!d.helpful?.length && !d.laughs?.length && !d.discussions?.length && <Empty emoji="🌤️" title="Highlights appear as the week goes on" />}
      </div>
    </main>
  );
}
