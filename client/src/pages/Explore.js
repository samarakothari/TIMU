import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import Icon from '../components/Icon';
import SearchBox from '../components/SearchBox';
import SwipeDeck, { staticFeed } from '../components/SwipeDeck';
import { Avatar, UserName, PageLoading, Empty, Tabs, Spinner } from '../components/ui';
import { api, qs, mediaUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { compact, plural, timeAgo } from '../lib/format';
import { REACTION_MAP, TIMU_CATEGORY } from '../lib/constants';

export function MiniPost({ post }) {
  const top = Object.entries(post.reactions.counts).sort((a, b) => b[1] - a[1])[0];
  return (
    <Link to={`/p/${post.id}`} className="mini-post">
      <div className="row gap-8 tiny muted"><Avatar user={post.author} size={22} /><span className="truncate grow">{post.author.displayName}</span><span>{timeAgo(post.createdAt)}</span></div>
      {post.images?.[0] && <img src={mediaUrl(post.images[0].url)} alt="" loading="lazy" />}
      {post.title && <div className="t clamp-2">{post.title}</div>}
      {post.body && <div className="b clamp-3">{post.body}</div>}
      <div className="row gap-10 tiny muted mt-4" style={{ marginTop: 'auto' }}>
        {post.category && <span className="cat-pill" style={{ '--c': post.category.color }}>{post.category.emoji} {post.category.name}</span>}
        <span className="grow" />
        {top && top[1] > 0 && REACTION_MAP[top[0]] && <span>{REACTION_MAP[top[0]].emoji} {compact(post.reactions.total)}</span>}
        <span className="row gap-4"><Icon name="comment" size={14} />{compact(post.commentsCount)}</span>
      </div>
    </Link>
  );
}

export function CommunityCard({ c, onJoined }) {
  const { user } = useAuth();
  const { error } = useToast();
  const navigate = useNavigate();
  const [joined, setJoined] = useState(c.membership?.status === 'active');
  const join = async (e) => {
    e.preventDefault();
    if (!user) return navigate('/login');
    try {
      if (joined) { await api.post(`/communities/${c.slug}/leave`); setJoined(false); }
      else { await api.post(`/communities/${c.slug}/join`); setJoined(true); onJoined?.(c); }
    } catch (err) { error(err); }
  };
  return (
    <Link to={`/communities/${c.slug}`} className="comm-card">
      <span className="comm-icon" style={{ '--c': c.color }}>{c.emoji}</span>
      <span className="grow" style={{ minWidth: 0 }}>
        <b className="row gap-6">{c.name}{c.isOfficial && <Icon name="check" size={14} style={{ color: 'var(--fuchsia)' }} title="Official community" />}</b>
        <span className="small muted clamp-2">{c.description}</span>
        <span className="tiny muted">{plural(c.memberCount, 'member')} · {plural(c.postCount, 'post')}</span>
      </span>
      {c.membership?.status !== 'banned' && <button className={`btn btn-sm ${joined ? 'btn-soft' : 'btn-dark'}`} onClick={join}>{joined ? 'Joined' : 'Join'}</button>}
    </Link>
  );
}

function Section({ title, icon, to, children }) {
  return (
    <section>
      <div className="section-head pad-x"><h2>{icon} {title}</h2>{to && <Link to={to}>See all</Link>}</div>
      {children}
    </section>
  );
}

export default function Explore() {
  const [d, setD] = useState(null);
  const { error } = useToast();
  useEffect(() => { api.get('/explore').then(setD).catch((e) => { error(e); setD({}); }); }, [error]);
  if (!d) return <main className="main-col wide"><PageLoading /></main>;
  return (
    <main className="main-col wide explore-clean">
      <div className="pad-x" style={{ paddingTop: 8 }}>
        <h1 className="h-page">Explore</h1>
        <p className="muted mt-4 mb-16">Pick a category and swipe through its posts, one at a time.</p>
        <SearchBox />
      </div>

      <Section title="Categories" icon="🧭">
        <div className="cat-grid pad-x">
          {d.categories?.map((c, i) => (
            <motion.div key={c.slug} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }}>
              <Link to={c.slug === TIMU_CATEGORY ? '/timus' : `/c/${c.slug}`} className="cat-card" style={{ '--c': c.color }}>
                <span className="em">{c.emoji}</span>
                <span className="grow" style={{ minWidth: 0 }}><b>{c.name}</b><span className="small muted clamp-2">{c.description}</span></span>
                <Icon name="right" size={18} />
              </Link>
            </motion.div>
          ))}
        </div>
      </Section>

      <div className="pad-x shortcut-row">
        <Link to="/advice" className="shortcut advice"><span className="em">🧭</span><span className="grow"><b>Advice Corner</b><span className="small muted">Anonymous questions, kind answers</span></span><Icon name="right" size={18} /></Link>
        <Link to="/leaderboard" className="shortcut"><span className="em">🏆</span><span className="grow"><b>Hall of Chaos</b><span className="small muted">The most-reacted TIMUs ever</span></span><Icon name="right" size={18} /></Link>
      </div>

      {d.topics?.length > 0 && (
        <Section title="Trending hashtags" icon="#️⃣">
          <div className="topic-cloud pad-x">{d.topics.slice(0, 12).map((t) => <Link key={t.tag} to={`/tags/${t.tag}`} className="chip">#{t.tag}</Link>)}</div>
        </Section>
      )}

      {d.communities?.length > 0 && (
        <Section title="Communities" icon="✨" to="/communities">
          <div className="grid-2 pad-x">{d.communities.slice(0, 4).map((c) => <CommunityCard key={c.slug} c={c} />)}</div>
        </Section>
      )}
      <div style={{ height: 40 }} />
    </main>
  );
}

export function Search() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const type = params.get('type') || 'all';
  const sort = params.get('sort') || 'relevant';
  const [res, setRes] = useState(null);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!q) { setRes(null); return; }
    setLoading(true);
    api.get(`/search${qs({ q, type, sort })}`).then(setRes).catch(() => setRes({})).finally(() => setLoading(false));
  }, [q, type, sort]);
  const set = (k, v) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p); };
  const loadMore = async () => {
    setMore(true);
    try {
      const r = await api.get(`/search${qs({ q, type, sort, cursor: res.postsNextCursor })}`);
      setRes((x) => ({ ...x, posts: [...x.posts, ...r.posts], postsNextCursor: r.postsNextCursor }));
    } finally { setMore(false); }
  };
  const tabs = [['all', 'All'], ['posts', 'Posts'], ['discussions', 'Discussions'], ['people', 'People'], ['communities', 'Communities'], ['categories', 'Categories'], ['tags', 'Hashtags']].map(([key, label]) => ({ key, label }));
  const nothing = res && !['posts', 'people', 'communities', 'categories', 'tags'].some((k) => res[k]?.length);
  return (
    <main className="main-col">
      <div className="pad-x" style={{ paddingTop: 8 }}>
        <SearchBox initial={q} autoFocus={!q} onSubmit={(t) => set('q', t)} />
      </div>
      {q && (
        <div className="sticky-head pad-x mt-8">
          <Tabs tabs={tabs} value={type} onChange={(k) => set('type', k)} layoutId="searchtab" />
          {['posts', 'discussions', 'all'].includes(type) && (
            <div className="row gap-8" style={{ padding: '10px 0' }}>
              {[['relevant', 'Most relevant'], ['latest', 'Latest'], ['top', 'Top']].map(([k, l]) => <button key={k} className={`chip sm ${sort === k ? 'active' : ''}`} onClick={() => set('sort', k)}>{l}</button>)}
            </div>
          )}
        </div>
      )}
      <div className="pad-x mt-12 stack gap-16">
        {!q && <Empty emoji="🔎" title="Search TIMU">Find posts, people, communities, categories and #hashtags.</Empty>}
        {loading && <div className="row center" style={{ padding: 30 }}><Spinner /></div>}
        {!loading && nothing && <Empty emoji="🫧" title={`No results for “${q}”`}>Try different words, or check the spelling.</Empty>}
        {!loading && res && (
          <>
            {res.categories?.length > 0 && <div className="grid-2">{res.categories.map((c) => <Link key={c.slug} to={`/c/${c.slug}`} className="cat-tile" style={{ '--c': c.color, minHeight: 90 }}><span className="em">{c.emoji}</span><h4>{c.name}</h4></Link>)}</div>}
            {res.tags?.length > 0 && <div className="topic-cloud">{res.tags.map((t) => <Link key={t.tag} to={`/tags/${t.tag}`} className="chip">#{t.tag} <span className="tiny muted">{compact(t.n)}</span></Link>)}</div>}
            {res.people?.length > 0 && (
              <div className="card card-pad">
                {type === 'all' && <div className="eyebrow mb-8">People</div>}
                {res.people.map((u) => (
                  <Link key={u.username} to={`/u/${u.username}`} className="person-row"><Avatar user={u} size={44} /><span className="grow" style={{ minWidth: 0 }}><b><UserName user={u} link={false} /></b><span className="small muted">@{u.username}{u.bio ? ` · ${u.bio}` : ''}</span></span></Link>
                ))}
              </div>
            )}
            {res.communities?.length > 0 && <div className="stack gap-8">{res.communities.map((c) => <CommunityCard key={c.slug} c={c} />)}</div>}
            {res.posts?.length > 0 && (
              <div>
                {type === 'all' && <div className="eyebrow mb-8">Posts</div>}
                <SwipeDeck key={`${q}:${type}:${sort}`} feed={staticFeed(res.posts, (fn) => setRes((x) => ({ ...x, posts: typeof fn === 'function' ? fn(x.posts) : fn })), { hasMore: !!res.postsNextCursor, loading: more, loadMore })} />
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
