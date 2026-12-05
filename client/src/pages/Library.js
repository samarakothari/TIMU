import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon';
import Feed from '../components/Feed';
import { Empty, PageLoading, useInfinite, useConfirm } from '../components/ui';
import { api, qs } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { timeAgo, fullDate } from '../lib/format';
import { PURPOSE_MAP, TYPE_MAP } from '../lib/constants';

export function Saved() {
  const feed = useInfinite((cursor) => api.get(`/me/bookmarks${qs({ cursor })}`), []);
  return (
    <main className="main-col">
      <div className="pad-x mb-16">
        <h1 className="h-page">Saved</h1>
        <p className="muted small">Only you can see what you’ve saved.</p>
      </div>
      <div className="pad-x"><Feed feed={feed} empty={<Empty emoji="🔖" title="Nothing saved yet">Tap the bookmark on any post to keep it here for later.</Empty>} /></div>
    </main>
  );
}

export function Drafts() {
  const [items, setItems] = useState(null);
  const { toast, error } = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  useEffect(() => { api.get('/me/drafts').then((d) => setItems(d.items)).catch((e) => { error(e); setItems([]); }); }, [error]);
  const publish = async (p) => {
    try { const r = await api.post(`/posts/${p.id}/publish`); setItems((l) => l.filter((x) => x.id !== p.id)); toast(r.post?.status === 'pending' ? 'Sent for review before it goes live' : 'Posted!'); if (r.post?.status === 'published') navigate(`/p/${p.id}`); } catch (e) { error(e); }
  };
  const remove = async (p) => {
    if (!(await confirm({ title: 'Delete this draft?', confirmLabel: 'Delete', danger: true }))) return;
    try { await api.del(`/posts/${p.id}`); setItems((l) => l.filter((x) => x.id !== p.id)); toast('Draft deleted'); } catch (e) { error(e); }
  };
  return (
    <main className="main-col">
      <div className="pad-x mb-16 row between">
        <div><h1 className="h-page">Drafts</h1><p className="muted small">Saved but not posted. Only you can see these.</p></div>
        <Link to="/create" className="btn btn-primary btn-sm"><Icon name="plus" size={16} /> New</Link>
      </div>
      <div className="pad-x stack gap-12">
        {!items ? <PageLoading /> : !items.length ? <Empty emoji="📝" title="No drafts">When you save a post as a draft, it shows up here.</Empty> : items.map((p) => (
          <article key={p.id} className="card pad stack gap-8">
            <div className="row gap-6 wrap tiny muted">
              {p.category && <span className="chip sm">{p.category.emoji} {p.category.name}</span>}
              {p.type && TYPE_MAP[p.type] && <span className="chip sm">{TYPE_MAP[p.type].label}</span>}
              {p.purpose && PURPOSE_MAP[p.purpose] && <span className="chip sm">{PURPOSE_MAP[p.purpose].emoji} {PURPOSE_MAP[p.purpose].label}</span>}
              {p.isAnon && <span className="chip sm"><Icon name="ghost" size={13} /> Anonymous</span>}
              <span title={fullDate(p.updatedAt || p.createdAt)}>Edited {timeAgo(p.updatedAt || p.createdAt)}</span>
            </div>
            {p.title && <h3 style={{ fontSize: 17 }}>{p.title}</h3>}
            <p className="clamp-3 small" style={{ whiteSpace: 'pre-wrap' }}>{p.body || <span className="muted">(no text yet)</span>}</p>
            <div className="row gap-8">
              <Link className="btn btn-soft btn-sm" to={`/create?edit=${p.id}`}><Icon name="edit" size={15} /> Edit</Link>
              <button className="btn btn-primary btn-sm" onClick={() => publish(p)}><Icon name="send" size={15} /> Post now</button>
              <button className="btn btn-ghost btn-sm" onClick={() => remove(p)} aria-label="Delete draft"><Icon name="trash" size={15} /></button>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}

const MILESTONES = [
  ['posts', 'Posts shared', [1, 10, 25, 50, 100]],
  ['comments', 'Comments left', [1, 10, 50, 100, 250]],
  ['helpful', 'Times your comments were marked helpful', [1, 10, 50, 100]],
  ['communities', 'Communities joined', [1, 3, 5, 10]],
  ['prompts', 'Daily prompts answered', [1, 5, 15, 30]],
];

export function Badges() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  useEffect(() => { api.get('/me/badges').then(setD).catch(() => setD({ badges: [], stats: {} })); }, []);
  if (!d) return <main className="main-col"><PageLoading /></main>;
  const earned = d.badges.filter((b) => b.earned).length;
  return (
    <main className="main-col">
      <div className="pad-x mb-16">
        <h1 className="h-page">Badges & milestones</h1>
        <p className="muted small">You’ve earned {earned} of {d.badges.length}. Badges celebrate being kind and taking part — there are no rankings, streaks or leaderboards on TIMU.</p>
      </div>
      <div className="pad-x grid-2">
        {d.badges.map((b) => (
          <div key={b.key} className="card pad stack gap-6" style={{ opacity: b.earned ? 1 : 0.55 }}>
            <span style={{ fontSize: 34, filter: b.earned ? 'none' : 'grayscale(1)' }}>{b.emoji}</span>
            <b>{b.name}</b>
            <span className="small muted">{b.description}</span>
            <span className="tiny">{b.earned ? <span className="status-pill ok">Earned {fullDate(b.awardedAt)}</span> : <span className="status-pill neutral">Not yet</span>}</span>
          </div>
        ))}
      </div>
      <section className="card pad mt-24 flush-mobile">
        <h2 className="h-section">Your milestones</h2>
        <p className="small muted">Private to you, @{user.username}.</p>
        {MILESTONES.map(([k, label, steps]) => {
          const v = d.stats[k] || 0;
          const next = steps.find((s) => s > v);
          const prev = [...steps].reverse().find((s) => s <= v) || 0;
          const pct = next ? Math.round(((v - prev) / (next - prev)) * 100) : 100;
          return (
            <div key={k} className="stack gap-6" style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
              <div className="row between small"><span>{label}</span><b>{v}{next ? <span className="muted" style={{ fontWeight: 500 }}> / {next}</span> : ' 🎉'}</b></div>
              <div className="hbar"><div style={{ width: `${pct}%` }} /></div>
            </div>
          );
        })}
      </section>
    </main>
  );
}
