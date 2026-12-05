import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon';
import Feed from '../components/Feed';
import { CommunityCard } from './Explore';
import { Avatar, UserName, Tabs, Empty, PageLoading, Modal, Menu, MenuItem, useInfinite, useConfirm, Switch } from '../components/ui';
import ReportDialog from '../components/ReportDialog';
import { api, qs } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { timeAgo, plural } from '../lib/format';

const EMOJIS = ['🌱', '📖', '🎧', '🎬', '⚽', '🧠', '🎨', '🎮', '🚀', '🐾', '🍳', '📸', '🌍', '💻', '🎤', '🧶', '🏀', '🌙'];
const COLORS = ['#fb7185', '#ec4899', '#d946ef', '#a855f7', '#6366f1', '#3b82f6', '#0ea5e9', '#14b8a6', '#22c55e', '#eab308', '#f97316', '#ef4444'];

export function CommunityForm({ initial, onSaved, onCancel }) {
  const { error } = useToast();
  const editing = !!initial;
  const [f, setF] = useState(initial ? { name: initial.name, description: initial.description, topic: initial.topic, emoji: initial.emoji, color: initial.color, rules: initial.rules, chatEnabled: initial.chatEnabled }
    : { name: '', slug: '', description: '', topic: 'general', emoji: '🌱', color: '#6366f1', rules: [] });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const save = async () => {
    setBusy(true);
    try {
      const r = editing ? await api.patch(`/communities/${initial.slug}`, f) : await api.post('/communities', { ...f, rules: f.rules.length ? f.rules : undefined });
      onSaved(r.community);
    } catch (e) { error(e); } finally { setBusy(false); }
  };
  return (
    <div className="stack gap-12">
      <div className="row gap-12">
        <span className="comm-icon" style={{ '--c': f.color }}>{f.emoji}</span>
        <div className="field grow"><label htmlFor="cn">Name</label><input id="cn" className="input" value={f.name} maxLength={40} onChange={(e) => { set('name', e.target.value); if (!editing) set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30)); }} /></div>
      </div>
      {!editing && <div className="field"><label htmlFor="cs">URL</label><div className="row gap-6"><span className="muted small">timu.co.in/communities/</span><input id="cs" className="input" value={f.slug} maxLength={30} onChange={(e) => set('slug', e.target.value.toLowerCase())} /></div></div>}
      <div className="field"><label htmlFor="cd">Description</label><textarea id="cd" className="textarea" rows={3} maxLength={300} value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="What’s this community about?" /></div>
      <div className="field"><label htmlFor="ct">Topic</label>
        <select id="ct" className="select" value={f.topic} onChange={(e) => set('topic', e.target.value)}>
          {['general', 'books', 'music', 'movies', 'sports', 'study', 'creativity', 'gaming', 'business', 'tech', 'pets', 'food', 'wellbeing', 'fandom'].map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <div><div className="label mb-8">Icon</div><div className="row wrap gap-6">{EMOJIS.map((e) => <button key={e} className={`chip ${f.emoji === e ? 'active' : ''}`} style={{ fontSize: 18 }} onClick={() => set('emoji', e)}>{e}</button>)}</div></div>
      <div><div className="label mb-8">Colour</div><div className="row wrap gap-8">{COLORS.map((c) => <button key={c} aria-label={c} onClick={() => set('color', c)} style={{ width: 30, height: 30, borderRadius: '50%', background: c, boxShadow: f.color === c ? `0 0 0 3px var(--bg), 0 0 0 5px ${c}` : 'none' }} />)}</div></div>
      <div>
        <div className="row between mb-8"><div className="label">Rules {!editing && <span className="muted">(we’ll add sensible defaults if empty)</span>}</div>{f.rules.length < 10 && <button className="btn btn-soft btn-sm" onClick={() => set('rules', [...f.rules, { title: '', body: '' }])}><Icon name="plus" size={14} /> Add rule</button>}</div>
        <div className="stack gap-8">
          {f.rules.map((r, i) => (
            <div key={i} className="row gap-8" style={{ alignItems: 'flex-start' }}>
              <span className="rule"><span className="n">{i + 1}</span></span>
              <div className="stack gap-6 grow">
                <input className="input" placeholder="Rule" value={r.title} maxLength={60} onChange={(e) => set('rules', f.rules.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <input className="input" placeholder="Explain it (optional)" value={r.body} maxLength={300} onChange={(e) => set('rules', f.rules.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)))} />
              </div>
              <button className="icon-btn" onClick={() => set('rules', f.rules.filter((_, j) => j !== i))} aria-label="Remove rule"><Icon name="trash" size={18} /></button>
            </div>
          ))}
        </div>
      </div>
      {editing && <div className="setting-row"><div className="txt"><b>Group chat</b><span>Let members chat together in real time (text only, moderated).</span></div><Switch checked={f.chatEnabled} onChange={(v) => set('chatEnabled', v)} label="Group chat" /></div>}
      <div className="row gap-8" style={{ justifyContent: 'flex-end' }}>
        {onCancel && <button className="btn btn-soft" onClick={onCancel}>Cancel</button>}
        <button className="btn btn-primary" onClick={save} disabled={busy || f.name.length < 3 || f.description.length < 10}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create community'}</button>
      </div>
    </div>
  );
}

export function Communities() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [creating, setCreating] = useState(false);
  const tab = params.get('tab') || 'discover';
  const topic = params.get('topic') || '';
  const sort = params.get('sort') || 'popular';
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => {
      api.get(`/communities${qs({ q, topic, sort, mine: tab === 'mine' ? 'true' : undefined })}`).then(setData).catch(() => setData({ items: [], topics: [] }));
    }, q ? 200 : 0);
    return () => clearTimeout(t);
  }, [q, topic, sort, tab]);
  const set = (k, v) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };
  return (
    <main className="main-col">
      <div className="pad-x row between gap-12" style={{ paddingTop: 8 }}>
        <div><h1 className="h-page">Communities</h1><p className="muted small mt-4">Join spaces for the things you love. Each has its own feed, rules and group chat.</p></div>
        <button className="btn btn-primary" onClick={() => (user ? setCreating(true) : navigate('/login'))}><Icon name="plus" size={18} /> New</button>
      </div>
      <div className="sticky-head pad-x mt-12">
        <Tabs tabs={[{ key: 'discover', label: 'Discover' }, ...(user ? [{ key: 'mine', label: 'Your communities' }] : [])]} value={tab} onChange={(k) => set('tab', k)} layoutId="commtab" />
        <div className="row gap-8" style={{ padding: '10px 0' }}>
          <input className="input" placeholder="Search communities" value={q} onChange={(e) => setQ(e.target.value)} style={{ height: 38, padding: '0 12px' }} aria-label="Search communities" />
          <select className="select" value={sort} onChange={(e) => set('sort', e.target.value)} style={{ width: 'auto', height: 38, padding: '0 10px' }} aria-label="Sort">
            <option value="popular">Popular</option><option value="active">Most active</option><option value="new">Newest</option>
          </select>
        </div>
        {data?.topics?.length > 1 && (
          <div className="chips" style={{ paddingBottom: 10 }}>
            <button className={`chip sm ${!topic ? 'active' : ''}`} onClick={() => set('topic', '')}>All topics</button>
            {data.topics.map((t) => <button key={t.topic} className={`chip sm ${topic === t.topic ? 'active' : ''}`} onClick={() => set('topic', topic === t.topic ? '' : t.topic)}>{t.topic}</button>)}
          </div>
        )}
      </div>
      <div className="pad-x mt-8 stack gap-8">
        {!data ? <PageLoading /> : data.items.length ? data.items.map((c) => <CommunityCard key={c.slug} c={c} />)
          : <Empty emoji="🏝️" title={tab === 'mine' ? 'You haven’t joined any communities yet' : 'No communities found'} action={<button className="btn btn-primary" onClick={() => (user ? setCreating(true) : navigate('/login'))}>Start one</button>} />}
      </div>
      <Modal open={creating} onClose={() => setCreating(false)} title="Create a community" size="lg">
        <CommunityForm onSaved={(c) => { setCreating(false); navigate(`/communities/${c.slug}`); }} onCancel={() => setCreating(false)} />
      </Modal>
    </main>
  );
}

function Members({ community, canModerate, isOwner }) {
  const [items, setItems] = useState(null);
  const [banned, setBanned] = useState(false);
  const { toast, error } = useToast();
  const confirm = useConfirm();
  const load = () => api.get(`/communities/${community.slug}/members${qs({ status: banned ? 'banned' : 'active' })}`).then((d) => setItems(d.items)).catch(() => setItems([]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setItems(null); load(); }, [community.slug, banned]);
  const role = async (u, r) => { try { await api.post(`/communities/${community.slug}/members/${u.id}/role`, { role: r }); toast(r === 'moderator' ? `@${u.username} is now a moderator` : 'Moderator removed'); load(); } catch (e) { error(e); } };
  const ban = async (u, b) => {
    if (b && !(await confirm({ title: `Remove @${u.username}?`, body: 'They’ll be removed and can’t rejoin, post or chat here.', confirmLabel: 'Remove', danger: true }))) return;
    try { await api.post(`/communities/${community.slug}/members/${u.id}/ban`, { banned: b, reason: b ? 'Removed by moderators' : '' }); toast(b ? 'Member removed' : 'Member unbanned'); load(); } catch (e) { error(e); }
  };
  return (
    <div className="card card-pad">
      {canModerate && <div className="seg mb-12"><button className={!banned ? 'active' : ''} onClick={() => setBanned(false)}>Members</button><button className={banned ? 'active' : ''} onClick={() => setBanned(true)}>Removed</button></div>}
      {!items ? <PageLoading /> : !items.length ? <p className="muted small">No one here yet.</p> : items.map((u) => (
        <div key={u.id} className="person-row">
          <Avatar user={u} size={40} />
          <span className="grow" style={{ minWidth: 0 }}><b><UserName user={u} /></b><span className="tiny muted">@{u.username} · {u.role !== 'member' ? u.role : `joined ${timeAgo(u.joinedAt)}`}</span></span>
          {u.role !== 'member' && <span className="status-pill neutral">{u.role === 'owner' ? '👑 Owner' : '🛡️ Mod'}</span>}
          {canModerate && u.role !== 'owner' && (
            <Menu trigger={<button className="icon-btn sm" aria-label="Member options"><Icon name="more" size={18} /></button>}>
              {isOwner && !banned && (u.role === 'moderator' ? <MenuItem icon="shield" onClick={() => role(u, 'member')}>Remove moderator</MenuItem> : <MenuItem icon="shield" onClick={() => role(u, 'moderator')}>Make moderator</MenuItem>)}
              {banned ? <MenuItem icon="check" onClick={() => ban(u, false)}>Unban</MenuItem> : <MenuItem icon="block" danger onClick={() => ban(u, true)}>Remove from community</MenuItem>}
            </Menu>
          )}
        </div>
      ))}
    </div>
  );
}

function ModTools({ community, onUpdated }) {
  const [reports, setReports] = useState(null);
  const [log, setLog] = useState(null);
  const [editing, setEditing] = useState(false);
  const { toast, error } = useToast();
  const load = () => {
    api.get(`/communities/${community.slug}/reports`).then((d) => setReports(d.items)).catch(() => setReports([]));
    api.get(`/communities/${community.slug}/modlog`).then((d) => setLog(d.items)).catch(() => setLog([]));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [community.slug]);
  const remove = async (r) => { try { await api.post(`/communities/${community.slug}/remove`, { type: r.type, id: r.id, reason: 'Breaks community rules' }); toast('Removed'); load(); } catch (e) { error(e); } };
  const dismiss = async (r) => { try { await api.post(`/communities/${community.slug}/reports/dismiss`, { type: r.type, id: r.id }); toast('Dismissed'); load(); } catch (e) { error(e); } };
  return (
    <div className="stack gap-16">
      <div className="card card-pad">
        <div className="row between mb-12"><h3 className="h-sec">Community settings</h3><button className="btn btn-soft btn-sm" onClick={() => setEditing((e) => !e)}>{editing ? 'Close' : 'Edit'}</button></div>
        {editing ? <CommunityForm initial={community} onSaved={(c) => { setEditing(false); onUpdated(c); toast('Saved'); }} onCancel={() => setEditing(false)} /> : <p className="small muted">Edit name, description, rules, icon and chat settings.</p>}
      </div>
      <div className="card card-pad">
        <h3 className="h-sec mb-12">Reported in this community</h3>
        {!reports ? <PageLoading /> : !reports.length ? <p className="muted small">Nothing to review 🎉</p> : reports.map((r) => (
          <div key={r.id} className="queue-item" style={{ borderBottom: '1px solid var(--line)', padding: '12px 0' }}>
            <div className="row gap-8 wrap"><span className={`prio p${r.priority}`}>P{r.priority}</span><span className="status-pill neutral">{r.type.replace('_', ' ')}</span><span className="tiny muted">{r.reports} report{r.reports > 1 ? 's' : ''} · {r.reasons.join(', ')}</span></div>
            <p className="small clamp-3">{r.excerpt}</p>
            <div className="row gap-8">
              {r.postId && <Link to={`/p/${r.postId}`} className="btn btn-soft btn-sm">View</Link>}
              <button className="btn btn-danger-soft btn-sm" onClick={() => remove(r)}>Remove</button>
              {r.priority < 3 ? <button className="btn btn-ghost btn-sm" onClick={() => dismiss(r)}>Dismiss</button> : <span className="tiny muted">Safety team is reviewing</span>}
            </div>
          </div>
        ))}
      </div>
      <div className="card card-pad">
        <h3 className="h-sec mb-12">Moderation log</h3>
        {!log ? <PageLoading /> : !log.length ? <p className="muted small">No actions yet.</p> : (
          <div className="table-wrap"><table className="table"><thead><tr><th>When</th><th>By</th><th>Action</th><th>Reason</th></tr></thead><tbody>
            {log.map((a) => <tr key={a.id}><td className="tiny">{timeAgo(a.createdAt)}</td><td>@{a.actor}</td><td>{a.action.replace(/_/g, ' ')}</td><td className="small">{a.reason || a.excerpt || '—'}</td></tr>)}
          </tbody></table></div>
        )}
      </div>
    </div>
  );
}

export function CommunityPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { toast, error } = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'posts';
  const sort = params.get('sort') || 'latest';
  const [c, setC] = useState(null);
  const [err, setErr] = useState(null);
  const [reporting, setReporting] = useState(false);
  const confirm = useConfirm();
  useEffect(() => { setC(null); api.get(`/communities/${slug}`).then((d) => setC(d.community)).catch(setErr); }, [slug]);
  const feed = useInfinite((cursor) => api.get(`/feed${qs({ tab: sort, community: slug, cursor, window: 'all' })}`), [slug, sort]);
  const member = c?.membership?.status === 'active';
  const join = async () => {
    if (!user) return navigate('/login');
    try {
      if (member) {
        if (!(await confirm({ title: `Leave ${c.name}?`, body: 'You can rejoin anytime.', confirmLabel: 'Leave' }))) return;
        await api.post(`/communities/${slug}/leave`);
        setC((x) => ({ ...x, membership: null, memberCount: x.memberCount - 1 }));
      } else {
        const r = await api.post(`/communities/${slug}/join`);
        setC((x) => ({ ...x, membership: r.membership, memberCount: x.memberCount + 1 }));
        toast(`Welcome to ${c.name}!`);
      }
    } catch (e) { error(e); }
  };
  const set = (k, v) => { const p = new URLSearchParams(params); p.set(k, v); setParams(p, { replace: true }); };
  if (err) return <main className="main-col"><Empty emoji="🏝️" title="Community not found" action={<Link to="/communities" className="btn btn-primary">Browse communities</Link>} /></main>;
  if (!c) return <main className="main-col"><PageLoading /></main>;
  const tabs = [{ key: 'posts', label: 'Posts' }, { key: 'about', label: 'About' }, { key: 'members', label: 'Members' }, ...(c.canModerate ? [{ key: 'mod', label: 'Mod tools' }] : [])];
  return (
    <main className="main-col">
      <div className="comm-banner" style={{ '--c': c.color }} />
      <div className="pad-x" style={{ marginTop: -38, position: 'relative' }}>
        <div className="row between" style={{ alignItems: 'flex-end' }}>
          <span className="comm-icon lg" style={{ '--c': c.color }}>{c.emoji}</span>
          <div className="row gap-8">
            {member && c.chatEnabled && <Link to={`/communities/${slug}/chat`} className="btn btn-outline btn-sm"><Icon name="chat" size={16} /> Chat</Link>}
            {c.membership?.status === 'banned' ? <span className="status-pill removed">Removed</span> : <button className={`btn btn-sm ${member ? 'btn-soft' : 'btn-primary'}`} onClick={join}>{member ? 'Joined' : 'Join community'}</button>}
            <Menu trigger={<button className="icon-btn sm" aria-label="Community options"><Icon name="more" size={18} /></button>}>
              <MenuItem icon="link" onClick={() => { navigator.clipboard?.writeText(window.location.href); toast('Link copied'); }}>Copy link</MenuItem>
              {user && <MenuItem icon="flag" danger onClick={() => setReporting(true)}>Report community</MenuItem>}
            </Menu>
          </div>
        </div>
        <h1 className="h-page mt-12 row gap-8">{c.name}{c.isOfficial && <span className="badge-team">Official</span>}</h1>
        <p className="muted mt-4">{c.description}</p>
        <p className="small muted mt-8">{plural(c.memberCount, 'member')} · {plural(c.postsThisWeek, 'post')} this week · {c.topic}</p>
      </div>
      <div className="sticky-head pad-x mt-12"><Tabs tabs={tabs} value={tab} onChange={(k) => set('tab', k)} layoutId="ctab" /></div>
      <div className="pad-x mt-12">
        {tab === 'posts' && (
          <>
            <div className="row between mb-12">
              <div className="seg">{[['latest', 'Latest'], ['trending', 'Trending']].map(([k, l]) => <button key={k} className={sort === k ? 'active' : ''} onClick={() => set('sort', k)}>{l}</button>)}</div>
              {member && <Link to={`/create?community=${slug}`} className="btn btn-primary btn-sm"><Icon name="plus" size={16} /> Post</Link>}
            </div>
            <Feed feed={feed} hideCommunity empty={<Empty emoji={c.emoji} title="No posts yet" action={member ? <Link to={`/create?community=${slug}`} className="btn btn-primary">Write the first post</Link> : <button className="btn btn-primary" onClick={join}>Join to post</button>} />} />
          </>
        )}
        {tab === 'about' && (
          <div className="stack gap-12">
            <div className="card card-pad"><h3 className="h-sec mb-8">About</h3><p className="muted">{c.description}</p><p className="small muted mt-8">Created {new Date(c.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p></div>
            <div className="card card-pad"><h3 className="h-sec mb-8">Rules</h3>{c.rules.map((r, i) => <div key={i} className="rule"><span className="n">{i + 1}</span><div><b>{r.title}</b>{r.body && <p className="small muted">{r.body}</p>}</div></div>)}<p className="tiny muted mt-8">TIMU’s <Link to="/guidelines" className="bold">Community Guidelines</Link> apply everywhere too.</p></div>
            <div className="card card-pad"><h3 className="h-sec mb-8">Moderators</h3>{c.moderators.length ? c.moderators.map((m) => <div key={m.id} className="person-row"><Avatar user={m} size={36} /><span className="grow"><b><UserName user={m} /></b><span className="tiny muted"> {m.role}</span></span></div>) : <p className="small muted">Moderated by the TIMU safety team.</p>}</div>
          </div>
        )}
        {tab === 'members' && <Members community={c} canModerate={c.canModerate} isOwner={c.membership?.role === 'owner' || user?.role === 'admin'} />}
        {tab === 'mod' && c.canModerate && <ModTools community={c} onUpdated={(u) => setC((x) => ({ ...x, ...u }))} />}
      </div>
      <ReportDialog open={reporting} onClose={() => setReporting(false)} targetType="community" targetId={c.id} label="community" />
    </main>
  );
}
