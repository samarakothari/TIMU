import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import Icon from '../components/Icon';
import SearchBox from '../components/SearchBox';
import PostCard from '../components/PostCard';
import { Avatar, UserName, PageLoading, Empty, Tabs, Spinner } from '../components/ui';
import { api, qs, mediaUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { compact, plural, timeAgo } from '../lib/format';
import { REACTION_MAP } from '../lib/constants';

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
  const { user } = useAuth();
  const [followed, setFollowed] = useState({});
  useEffect(() => { api.get('/explore').then(setD).catch((e) => { error(e); setD({}); }); }, [error]);
  const follow = async (u) => {
    if (!user) return error('Log in to follow people.');
    try { const r = await api.post(`/users/${u.username}/follow`); setFollowed((f) => ({ ...f, [u.username]: r.relation.requested ? 'requested' : 'following' })); } catch (e) { error(e); }
  };
  if (!d) return <main className="main-col wide"><PageLoading /></main>;
  return (
    <main className="main-col wide">
      <div className="pad-x" style={{ paddingTop: 8 }}>
        <h1 className="h-page">Explore</h1>
        <p className="muted mt-4 mb-16">Find conversations, communities and people worth following.</p>
        <SearchBox />
      </div>

      {d.prompt && (
        <div className="pad-x mt-16">
          <div className="prompt-card">
            <div className="eyebrow">Daily discussion prompt</div>
            <h3>{d.prompt.text}</h3>
            <div className="row gap-8" style={{ position: 'relative', zIndex: 1 }}>
              <Link to={`/create?prompt=${d.prompt.id}`} className="btn btn-sm">Answer</Link>
              <Link to={`/prompts/${d.prompt.id}`} className="btn btn-sm btn-ghost-light">{d.prompt.answers ? plural(d.prompt.answers, 'answer') : 'See answers'}</Link>
            </div>
          </div>
        </div>
      )}

      <div className="pad-x mt-16">
        <Link to="/leaderboard" className="lb-banner">
          <span className="em">🏆</span>
          <span className="grow"><b>Hall of Chaos</b><br /><span className="small muted">The leaderboard: TIMU’s most-reacted stories of all time</span></span>
          <Icon name="right" size={18} />
        </Link>
      </div>

      <Section title="Categories" icon="🧭">
        <div className="grid-4 pad-x">
          {d.categories?.map((c, i) => (
            <motion.div key={c.slug} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
              <Link to={`/c/${c.slug}`} className="cat-tile" style={{ '--c': c.color }}>
                <span className="em">{c.emoji}</span>
                <div><h4>{c.name}</h4><p>{c.postsThisWeek ? `${plural(c.postsThisWeek, 'post')} this week` : c.description}</p></div>
              </Link>
            </motion.div>
          ))}
        </div>
      </Section>

      {d.trending?.length > 0 && (
        <Section title="Trending discussions" icon="🔥" to="/?tab=trending">
          <div className="mini-grid three pad-x">{d.trending.slice(0, 6).map((p) => <MiniPost key={p.id} post={p} />)}</div>
        </Section>
      )}

      {d.topics?.length > 0 && (
        <Section title="Trending topics" icon="#️⃣">
          <div className="topic-cloud pad-x">{d.topics.map((t) => <Link key={t.tag} to={`/tags/${t.tag}`} className="chip">#{t.tag} <span className="muted tiny">{compact(t.n)}</span></Link>)}</div>
        </Section>
      )}

      {d.memes?.length > 0 && (
        <Section title="Popular memes" icon="😂" to="/c/memes">
          <div className="masonry three pad-x">{d.memes.map((p) => <MiniPost key={p.id} post={p} />)}</div>
        </Section>
      )}

      {d.advice?.length > 0 && (
        <Section title="People asking for advice" icon="🧭" to="/?tab=latest&purpose=advice">
          <div className="mini-grid three pad-x">{d.advice.slice(0, 6).map((p) => <MiniPost key={p.id} post={p} />)}</div>
        </Section>
      )}

      {d.communities?.length > 0 && (
        <Section title="Suggested communities" icon="✨" to="/communities">
          <div className="grid-2 pad-x">{d.communities.slice(0, 6).map((c) => <CommunityCard key={c.slug} c={c} />)}</div>
        </Section>
      )}

      {d.creators?.length > 0 && (
        <Section title="New creators" icon="🌱">
          <div className="hscroll pad-x">
            {d.creators.map((u) => (
              <div key={u.username} className="card card-pad stack gap-8" style={{ width: 200, alignItems: 'center', textAlign: 'center' }}>
                <Link to={`/u/${u.username}`}><Avatar user={u} size={60} ring /></Link>
                <b className="truncate" style={{ maxWidth: '100%' }}><UserName user={u} /></b>
                <span className="tiny muted clamp-2" style={{ minHeight: 32 }}>{u.bio || `@${u.username}`}</span>
                <button className={`btn btn-sm btn-block ${followed[u.username] ? 'btn-soft' : 'btn-dark'}`} disabled={!!followed[u.username]} onClick={() => follow(u)}>{followed[u.username] === 'requested' ? 'Requested' : followed[u.username] ? 'Following' : 'Follow'}</button>
              </div>
            ))}
          </div>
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
              <div className="feed">
                {type === 'all' && <div className="eyebrow">Posts</div>}
                {res.posts.map((p) => <PostCard key={p.id} post={p} />)}
                {res.postsNextCursor && <button className="btn btn-soft" onClick={loadMore} disabled={more}>{more ? 'Loading…' : 'More results'}</button>}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
