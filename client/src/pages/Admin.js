import React, { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Navigate, useParams } from 'react-router-dom';
import Icon from '../components/Icon';
import { Avatar, UserName, PageLoading, Empty, Modal, Switch } from '../components/ui';
import { api, qs, mediaUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { fullDate, timeAgo, compact } from '../lib/format';

const SECTIONS = [
  ['', 'Overview', 'chart'], ['reports', 'Reports', 'flag'], ['appeals', 'Appeals', 'shield'], ['support', 'Support', 'help'],
  ['users', 'Users', 'users'], ['daily', 'Daily TIMUs', 'sparkle'], ['categories', 'Categories', 'layers'], ['prompts', 'Prompts', 'sparkle'], ['history', 'Mod log', 'clock'],
];

function useLoad(path, deps = []) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const reload = useCallback(() => { setErr(null); return api.get(path).then(setData).catch(setErr); }, [path]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setData(null); reload(); }, [reload, ...deps]);
  return { data, err, reload };
}

const Loading = ({ err }) => (err ? <Empty emoji="⚠️" title="Couldn’t load">{err.message}</Empty> : <PageLoading />);

// ---------- Overview ----------
function Overview() {
  const { data, err } = useLoad('/admin/stats');
  if (!data) return <Loading err={err} />;
  const t = data.totals;
  const kpis = [
    ['Users', t.users, `+${t.new_users_week} this week`], ['Active today', t.dau, `${t.wau} this week · ${t.mau} this month`],
    ['Posts', t.posts, `${t.anon_posts} anonymous`], ['Comments', t.comments], ['Reactions', t.reactions],
  ];
  const alerts = [
    ['Open reports', t.open_reports, 'reports', t.urgent_reports ? `${t.urgent_reports} urgent` : null], ['Held for review', t.pending, 'reports'],
    ['Daily TIMUs to review', t.daily_pending, 'daily'], ['Pending appeals', t.pending_appeals, 'appeals'], ['Support tickets', t.open_tickets, 'support'], ['Suspended', t.suspended, 'users'], ['Banned', t.banned, 'users'],
  ];
  const maxG = Math.max(1, ...data.growth.map((g) => g.active));
  const maxS = Math.max(1, ...data.growth.map((g) => g.signups));
  const maxCat = Math.max(1, ...data.categories.map((c) => c.posts + c.comments));
  return (
    <div className="stack gap-20">
      <div className="grid-3">{alerts.map(([l, v, to, sub]) => (
        <Link key={l} to={`/admin/${to}`} className={`kpi ${v > 0 && to !== 'users' ? 'alert' : ''}`}><div className="v">{v}</div><div className="l">{l}{sub && <span style={{ color: 'var(--danger)' }}> · {sub}</span>}</div></Link>
      ))}</div>
      <div className="grid-3">{kpis.map(([l, v, sub]) => <div key={l} className="kpi"><div className="v">{compact(v)}</div><div className="l">{l}</div>{sub && <div className="tiny muted mt-4">{sub}</div>}</div>)}</div>
      <section className="card pad">
        <h2 className="h-section">Daily active users · last 30 days</h2>
        <div className="bars" role="img" aria-label="Daily active users chart">{data.growth.map((g) => <div key={g.day} className="bar" style={{ height: `${(g.active / maxG) * 100}%` }} data-tip={`${fullDate(g.day)}: ${g.active} active`} />)}</div>
        <h2 className="h-section mt-20">Signups</h2>
        <div className="bars" style={{ height: 80 }} role="img" aria-label="Signups chart">{data.growth.map((g) => <div key={g.day} className="bar" style={{ height: `${(g.signups / maxS) * 100}%` }} data-tip={`${fullDate(g.day)}: ${g.signups} signups, ${g.posts} posts`} />)}</div>
      </section>
      <div className="grid-2">
        <section className="card pad">
          <h2 className="h-section">Category activity · 30 days</h2>
          {data.categories.map((c) => (
            <div key={c.slug} className="stack gap-4 mt-12">
              <div className="row between small"><span>{c.emoji} {c.name}</span><span className="muted">{c.posts} posts · {c.comments} comments · {c.followers} followers</span></div>
              <div className="hbar"><div style={{ width: `${((c.posts + c.comments) / maxCat) * 100}%` }} /></div>
            </div>
          ))}
        </section>
        <section className="card pad">
          <h2 className="h-section">Report reasons · 30 days</h2>
          {!data.reasons.length ? <p className="small muted mt-8">No reports in the last 30 days.</p> : data.reasons.map((r) => <div key={r.reason} className="row between small" style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}><span>{r.reason.replace(/_/g, ' ')}</span><b>{r.n}</b></div>)}
          <h2 className="h-section mt-20">Ages</h2>
          <div className="row gap-6 wrap mt-8">{data.ages.map((a) => <span key={a.age} className="chip sm">{a.age}: {a.n}</span>)}</div>
        </section>
      </div>
    </div>
  );
}

// ---------- Reports queue ----------
const DECISIONS = [
  ['dismiss', 'Dismiss (no violation)', 'btn-soft'], ['remove', 'Remove content', 'btn-danger-soft'], ['warn', 'Remove + warn', 'btn-danger-soft'],
  ['suspend', 'Remove + suspend', 'btn-danger-soft'], ['ban', 'Remove + ban', 'btn-danger'],
];

function Resolve({ item, onDone }) {
  const { toast, error } = useToast();
  const [decision, setDecision] = useState(null);
  const [reason, setReason] = useState('');
  const [days, setDays] = useState(3);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try { await api.post('/admin/reports/resolve', { targetType: item.targetType, targetId: item.targetId, decision, reason, days: decision === 'suspend' ? Number(days) : undefined }); toast('Resolved'); setDecision(null); onDone(); } catch (e) { error(e); } finally { setBusy(false); }
  };
  const choices = item.status === 'removed' ? [['restore', 'Restore content', 'btn-soft'], ...DECISIONS.filter(([d]) => d !== 'remove')] : DECISIONS;
  return (
    <>
      <div className="row gap-6 wrap">{choices.map(([d, l, cls]) => <button key={d} className={`btn btn-sm ${cls}`} onClick={() => { setDecision(d); setReason(d === 'dismiss' ? 'Reviewed — no violation' : ''); }}>{l}</button>)}</div>
      <Modal open={!!decision} onClose={() => setDecision(null)} title="Confirm decision" footer={<><button className="btn btn-soft" onClick={() => setDecision(null)}>Cancel</button><button className="btn btn-primary" disabled={reason.trim().length < 3 || busy} onClick={submit}>{busy ? 'Saving…' : 'Confirm'}</button></>}>
        <p className="small muted">The person will see this reason in their Inbox and can appeal (except dismissals). Reporters are told the outcome, not the details.</p>
        <div className="field mt-12"><label htmlFor="rs-r">Reason</label><input id="rs-r" className="input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Bullying another user" /></div>
        {decision === 'suspend' && <div className="field mt-12"><label htmlFor="rs-d">Days</label><input id="rs-d" className="input" type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} /></div>}
      </Modal>
    </>
  );
}

function RevealAuthor({ item }) {
  const [a, setA] = useState(null);
  const { error } = useToast();
  if (a) return <span className="small">Written by <Link className="link" to={`/u/${a.username}`}>@{a.username}</Link> · {a.age}y · {a.strikes} strikes · {a.status}</span>;
  return <button className="btn btn-ghost btn-sm" onClick={() => api.get(`/admin/content/${item.targetType}/${item.targetId}`).then((d) => setA(d.author)).catch(error)}><Icon name="eye" size={15} /> Reveal anonymous author (logged)</button>;
}

function Reports() {
  const [f, setF] = useState({ status: 'open', type: 'all', source: 'all' });
  const { data, err, reload } = useLoad(`/admin/reports${qs(f)}`);
  return (
    <div className="stack gap-12">
      <div className="row gap-8 wrap">
        {['open', 'actioned', 'dismissed'].map((s) => <button key={s} className={`chip ${f.status === s ? 'active' : ''}`} onClick={() => setF({ ...f, status: s })}>{s}</button>)}
        <select className="select" style={{ width: 'auto' }} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} aria-label="Type">{['all', 'post', 'comment', 'user', 'dm_message', 'advice_answer'].map((t) => <option key={t}>{t}</option>)}</select>
        <select className="select" style={{ width: 'auto' }} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} aria-label="Source"><option value="all">all sources</option><option value="user">user reports</option><option value="system">auto-moderation</option></select>
        <button className="icon-btn sm" onClick={reload} aria-label="Refresh"><Icon name="refresh" size={17} /></button>
      </div>
      {!data ? <Loading err={err} /> : !data.items.length ? <Empty emoji="🎉" title="Queue is clear">Nothing to review here.</Empty> : data.items.map((it) => (
        <article key={`${it.targetType}:${it.targetId}`} className="card queue-item">
          <div className="row gap-8 wrap">
            <span className={`prio p${it.priority}`}>P{it.priority}</span>
            <span className="chip sm">{it.targetType.replace('_', ' ')}</span>
            {it.reasons.map((r) => <span key={r} className="chip sm">{data.reasons[r] || r}</span>)}
            <span className="tiny muted">{it.reports} report{it.reports > 1 ? 's' : ''} · {it.sources.includes('system') ? 'auto-flagged · ' : ''}first {timeAgo(it.firstAt)}</span>
            {it.status && <span className={`status-pill ${it.status === 'published' || it.status === 'active' ? 'ok' : it.status === 'pending' ? 'pending' : 'removed'}`}>{it.status}</span>}
          </div>
          {it.context?.title && <b>{it.context.title}</b>}
          {it.context?.post_title && <span className="tiny muted">On post: {it.context.post_title}</span>}
          <p className="small" style={{ whiteSpace: 'pre-wrap', background: 'var(--surface-2)', padding: 12, borderRadius: 12 }}>{it.excerpt}</p>
          {it.context?.images?.length > 0 && <div className="row gap-6">{it.context.images.map((im) => <img key={im.url} src={mediaUrl(im.url)} alt="" style={{ width: 90, height: 90, objectFit: 'cover', borderRadius: 10 }} />)}</div>}
          {it.details.length > 0 && <div className="stack gap-4">{it.details.map((d, i) => <span key={i} className="tiny muted">Reporter note: “{d}”</span>)}</div>}
          <div className="row gap-8 wrap">
            {it.owner ? <span className="row gap-6 small"><Avatar user={it.owner} size={24} /><UserName user={it.owner} showHandle /> · {it.owner.age}y · {it.owner.strikes} strikes · {it.owner.status}</span> : it.anonAuthor ? <RevealAuthor item={it} /> : null}
            {it.targetType === 'post' && <Link className="btn btn-ghost btn-sm" to={`/p/${it.targetId}`}>Open post</Link>}
            {it.targetType === 'comment' && it.context?.post_id && <Link className="btn btn-ghost btn-sm" to={`/p/${it.context.post_id}`}>Open thread</Link>}
          </div>
          {f.status === 'open' ? <Resolve item={it} onDone={reload} /> : it.resolution && <span className="small muted">Resolution: {it.resolution}</span>}
        </article>
      ))}
    </div>
  );
}

// ---------- Appeals ----------
function Appeals() {
  const [status, setStatus] = useState('pending');
  const { data, err, reload } = useLoad(`/admin/appeals?status=${status}`);
  const { toast, error } = useToast();
  const [resp, setResp] = useState({});
  const decide = async (id, decision) => {
    try { await api.post(`/admin/appeals/${id}`, { decision, response: resp[id] || (decision === 'overturned' ? 'You were right, sorry about that.' : 'The content broke the Community Guidelines.') }); toast('Appeal decided'); reload(); } catch (e) { error(e); }
  };
  return (
    <div className="stack gap-12">
      <div className="row gap-8">{['pending', 'upheld', 'overturned'].map((s) => <button key={s} className={`chip ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)}>{s}</button>)}</div>
      {!data ? <Loading err={err} /> : !data.items.length ? <Empty emoji="⚖️" title="No appeals here" /> : data.items.map((a) => (
        <article key={a.id} className="card queue-item">
          <div className="row gap-8 wrap small"><Avatar user={a.user} size={26} /><b>@{a.user.username}</b><span className="muted">appealed a <b>{a.action.action}</b> · {timeAgo(a.createdAt)}</span></div>
          <div className="small">Original reason: {a.action.reason}</div>
          {a.action.excerpt && <p className="small muted" style={{ borderLeft: '3px solid var(--line)', paddingLeft: 10 }}>“{a.action.excerpt}”</p>}
          <p className="small" style={{ background: 'var(--surface-2)', padding: 12, borderRadius: 12 }}>{a.message}</p>
          {status === 'pending' ? (
            <>
              <input className="input" placeholder="Response to the user (optional)" maxLength={500} value={resp[a.id] || ''} onChange={(e) => setResp({ ...resp, [a.id]: e.target.value })} />
              <div className="row gap-8"><button className="btn btn-primary btn-sm" onClick={() => decide(a.id, 'overturned')}>Overturn</button><button className="btn btn-soft btn-sm" onClick={() => decide(a.id, 'upheld')}>Uphold</button></div>
            </>
          ) : <span className="small muted">Response: {a.response}</span>}
        </article>
      ))}
    </div>
  );
}

// ---------- Support ----------
function SupportTickets() {
  const [status, setStatus] = useState('open');
  const { data, err, reload } = useLoad(`/admin/support?status=${status}`);
  const { toast, error } = useToast();
  const [reply, setReply] = useState({});
  const act = async (t, next) => {
    try { await api.post(`/admin/support/${t.id}`, { status: next, reply: reply[t.id] || '' }); toast(next === 'closed' ? 'Ticket closed' : 'Reopened'); reload(); } catch (e) { error(e); }
  };
  return (
    <div className="stack gap-12">
      <div className="row gap-8">{['open', 'closed'].map((s) => <button key={s} className={`chip ${status === s ? 'active' : ''}`} onClick={() => setStatus(s)}>{s}</button>)}</div>
      {!data ? <Loading err={err} /> : !data.items.length ? <Empty emoji="📭" title="No tickets" /> : data.items.map((t) => (
        <article key={t.id} className="card queue-item">
          <div className="row gap-8 wrap small"><span className={`chip sm ${t.topic === 'safety' ? 'active' : ''}`}>{t.topicLabel}</span><span className="muted">{t.username ? `@${t.username}` : 'Signed-out visitor'}{t.email ? ` · ${t.email}` : ''} · {timeAgo(t.createdAt)}</span></div>
          <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{t.message}</p>
          {status === 'open' ? (
            <>
              {t.hasAccount ? <textarea className="textarea" rows={2} maxLength={2000} placeholder="Reply (sent to their Inbox)" value={reply[t.id] || ''} onChange={(e) => setReply({ ...reply, [t.id]: e.target.value })} /> : <span className="tiny muted">No account — reply by email.</span>}
              <div><button className="btn btn-primary btn-sm" onClick={() => act(t, 'closed')}>{reply[t.id] ? 'Send reply & close' : 'Close'}</button></div>
            </>
          ) : <div><button className="btn btn-soft btn-sm" onClick={() => act(t, 'open')}>Reopen</button></div>}
        </article>
      ))}
    </div>
  );
}

// ---------- Users ----------
function UserDetail({ id, onClose, onChanged }) {
  const { user: me } = useAuth();
  const { toast, error } = useToast();
  const [d, setD] = useState(null);
  const [action, setAction] = useState(null);
  const [reason, setReason] = useState('');
  const [days, setDays] = useState(3);
  const [role, setRole] = useState('moderator');
  const load = useCallback(() => api.get(`/admin/users/${id}`).then(setD).catch(error), [id, error]);
  useEffect(() => { if (id) { setD(null); load(); } }, [id, load]);
  const run = async () => {
    try { await api.post(`/admin/users/${id}/action`, { action, reason, days: action === 'suspend' ? Number(days) : undefined, role: action === 'role' ? role : undefined }); toast('Done'); setAction(null); setReason(''); load(); onChanged(); } catch (e) { error(e); }
  };
  const u = d?.user;
  const actions = !u ? [] : [
    ['warn', 'Warn'], u.status === 'suspended' ? ['unsuspend', 'Lift suspension'] : ['suspend', 'Suspend'],
    ...(me.role === 'admin' ? [u.status === 'banned' ? ['unban', 'Unban'] : ['ban', 'Ban'], ['role', 'Change role']] : []),
  ];
  return (
    <Modal open={!!id} onClose={onClose} title="User" size="lg">
      {!d ? <PageLoading /> : (
        <div className="stack gap-16">
          <div className="row gap-12"><Avatar user={u} size={52} /><div><b>{u.displayName}</b> <span className="muted">@{u.username}</span><div className="tiny muted">{u.email && `${u.email} · `}{u.age}y · {u.role} · {u.status}{u.suspendedUntil && ` until ${fullDate(u.suspendedUntil)}`} · {u.strikes} strikes · joined {fullDate(u.createdAt)}</div></div></div>
          {u.bio && <p className="small">{u.bio}</p>}
          <div className="row gap-6 wrap">{actions.map(([a, l]) => <button key={a} className={`btn btn-sm ${['ban', 'suspend'].includes(a) ? 'btn-danger-soft' : 'btn-soft'}`} onClick={() => setAction(a)}>{l}</button>)}<Link className="btn btn-ghost btn-sm" to={`/u/${u.username}`} onClick={onClose}>View profile</Link></div>
          {action && (
            <div className="card pad stack gap-8">
              <b className="small">{action}</b>
              <input className="input" placeholder="Reason (shown to the user)" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
              {action === 'suspend' && <input className="input" type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} aria-label="Days" />}
              {action === 'role' && <select className="select" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role"><option>user</option><option>moderator</option><option>admin</option></select>}
              <div className="row gap-8"><button className="btn btn-primary btn-sm" disabled={reason.trim().length < 3} onClick={run}>Confirm</button><button className="btn btn-soft btn-sm" onClick={() => setAction(null)}>Cancel</button></div>
            </div>
          )}
          <div className="grid-2">
            <div><h3 className="small">Reports against</h3>{!d.reportsAgainst.length ? <p className="tiny muted">None</p> : d.reportsAgainst.map((r) => <div key={r.reason} className="row between tiny"><span>{r.reason}</span><b>{r.n}</b></div>)}</div>
            <div><h3 className="small">Recent posts</h3>{d.recentPosts.map((p) => <div key={p.id} className="tiny truncate"><Link to={`/p/${p.id}`} onClick={onClose}>{p.isAnon ? '👻 ' : ''}{p.title || '(untitled)'}</Link> <span className="muted">· {p.status}</span></div>)}</div>
          </div>
          <div><h3 className="small">Moderation history</h3>{!d.actions.length ? <p className="tiny muted">None</p> : d.actions.map((a) => <div key={a.id} className="tiny" style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}><b>{a.action}</b> by {a.actor} · {timeAgo(a.createdAt)} — {a.reason}</div>)}</div>
        </div>
      )}
    </Modal>
  );
}

function Users() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [cursor, setCursor] = useState(0);
  const { data, err, reload } = useLoad(`/admin/users${qs({ q: query, status, cursor })}`);
  const [open, setOpen] = useState(null);
  return (
    <div className="stack gap-12">
      <form className="row gap-8 wrap" onSubmit={(e) => { e.preventDefault(); setCursor(0); setQuery(q); }}>
        <input className="input" style={{ maxWidth: 280 }} placeholder="Search username, name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-dark btn-sm">Search</button>
        {['all', 'active', 'suspended', 'banned'].map((s) => <button type="button" key={s} className={`chip ${status === s ? 'active' : ''}`} onClick={() => { setCursor(0); setStatus(s); }}>{s}</button>)}
      </form>
      {!data ? <Loading err={err} /> : (
        <div className="card table-wrap"><table className="table"><thead><tr><th>User</th><th>Age</th><th>Role</th><th>Status</th><th>Posts</th><th>Reports</th><th>Strikes</th><th>Joined</th></tr></thead>
          <tbody>{data.items.map((u) => (
            <tr key={u.id} onClick={() => setOpen(u.id)} style={{ cursor: 'pointer' }}>
              <td><span className="row gap-8"><Avatar user={u} size={26} /><span><b>{u.displayName}</b><br /><span className="tiny muted">@{u.username}{u.email ? ` · ${u.email}` : ''}</span></span></span></td>
              <td>{u.age}</td><td>{u.role}</td><td><span className={`status-pill ${u.status === 'active' ? 'ok' : u.status === 'suspended' ? 'pending' : 'removed'}`}>{u.status}</span></td>
              <td>{u.postCount}</td><td>{u.reportsAgainst || '—'}</td><td>{u.strikes || '—'}</td><td className="tiny">{fullDate(u.createdAt)}</td>
            </tr>
          ))}</tbody></table>
          {!data.items.length && <Empty emoji="🔍" title="No users found" />}
        </div>
      )}
      <div className="row gap-8">{cursor > 0 && <button className="btn btn-soft btn-sm" onClick={() => setCursor(Math.max(0, cursor - 50))}>← Previous</button>}{data?.nextCursor && <button className="btn btn-soft btn-sm" onClick={() => setCursor(data.nextCursor)}>Next →</button>}</div>
      <UserDetail id={open} onClose={() => setOpen(null)} onChanged={reload} />
    </div>
  );
}

// ---------- Daily TIMUs ----------
function Daily() {
  const { data, err, reload } = useLoad('/admin/daily');
  const { toast, error } = useToast();
  const [edits, setEdits] = useState({});
  const [busy, setBusy] = useState(null);
  const [cats, setCats] = useState([]);
  useEffect(() => { api.get('/categories').then((d) => setCats(d.categories)).catch(() => {}); }, []);
  if (!data) return <Loading err={err} />;
  const s = data.setup;
  const val = (d) => ({ title: d.title, body: d.body, categorySlug: d.category_slug, ...edits[d.id] });
  const set = (d, patch) => setEdits((x) => ({ ...x, [d.id]: { ...x[d.id], ...patch } }));
  const decide = async (d, publish) => {
    setBusy(d.id);
    try {
      if (publish && edits[d.id]) await api.patch(`/admin/daily/${d.id}`, val(d));
      await api.post(`/admin/daily/${d.id}`, { publish });
      toast(publish ? 'Published' : 'Binned');
      reload();
    } catch (e) { error(e); } finally { setBusy(null); }
  };
  return (
    <div className="stack gap-12">
      <div className={`notice ${s.aiReady && s.enabled ? 'info' : 'warn'}`}><Icon name="info" size={18} /><span>
        {!s.enabled ? 'Daily TIMUs are switched off (DAILY_TIMUS=false on the server).' : !s.aiReady ? 'Daily TIMUs need an Anthropic API key. Add ANTHROPIC_API_KEY to the server’s environment and redeploy.'
          : `${s.count} new drafts are written every day after ${String(s.hourUtc).padStart(2, '0')}:00 UTC. ${s.publish === 'auto' ? 'Drafts that pass the safety checks are published automatically.' : 'Nothing goes live until you publish it here.'} They post from the TIMU Originals account and are marked as AI-written.`}
      </span></div>
      {!data.items.length ? <Empty emoji="☕" title="No drafts waiting">New ones land here after each daily run.</Empty> : data.items.map((d) => {
        const v = val(d);
        return (
          <article key={d.id} className="card queue-item">
            <select className="select" value={v.categorySlug} onChange={(e) => set(d, { categorySlug: e.target.value })} aria-label="Category">{cats.map((c) => <option key={c.slug} value={c.slug}>{c.emoji} {c.name}</option>)}</select>
            <input className="input" value={v.title} maxLength={140} onChange={(e) => set(d, { title: e.target.value })} aria-label="Title" />
            <textarea className="textarea" rows={5} value={v.body} maxLength={2000} onChange={(e) => set(d, { body: e.target.value })} aria-label="Text" />
            <div className="row gap-8"><button className="btn btn-primary btn-sm" disabled={busy === d.id} onClick={() => decide(d, true)}>Publish</button><button className="btn btn-danger-soft btn-sm" disabled={busy === d.id} onClick={() => decide(d, false)}>Bin it</button></div>
          </article>
        );
      })}
      {data.runs.length > 0 && <div className="card pad"><h2 className="h-section">Last runs</h2>{data.runs.map((r) => <div key={r.day} className="row between small" style={{ padding: '6px 0' }}><span>{String(r.day).slice(0, 10)}</span><span className="muted">{r.status} · {r.drafts} drafts{r.error ? ` · ${r.error}` : ''}</span></div>)}</div>}
    </div>
  );
}

// ---------- Categories ----------
function Categories() {
  const { data, err, reload } = useLoad('/admin/categories');
  const { toast, error } = useToast();
  const [edit, setEdit] = useState(null);
  const save = async () => {
    const body = { name: edit.name, description: edit.description, emoji: edit.emoji, color: edit.color, isActive: edit.isActive, sensitive: edit.sensitive, filters: String(edit.filtersText || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) };
    try {
      if (edit.isNew) await api.post('/admin/categories', { ...body, slug: edit.slug });
      else await api.patch(`/admin/categories/${edit.slug}`, body);
      toast('Saved'); setEdit(null); reload();
    } catch (e) { error(e); }
  };
  if (!data) return <Loading err={err} />;
  return (
    <div className="stack gap-12">
      <div><button className="btn btn-primary btn-sm" onClick={() => setEdit({ isNew: true, slug: '', name: '', description: '', emoji: '💬', color: '#fb7185', isActive: true, sensitive: false, filtersText: '' })}><Icon name="plus" size={16} /> New category</button></div>
      <div className="card table-wrap"><table className="table"><thead><tr><th>Category</th><th>Followers</th><th>Filters</th><th>Status</th><th /></tr></thead>
        <tbody>{data.items.map((c) => (
          <tr key={c.slug}><td><b>{c.emoji} {c.name}</b>{c.sensitive && <span className="status-pill pending" style={{ marginLeft: 6 }}>sensitive</span>}<div className="tiny muted">{c.description}</div></td><td>{c.followers}</td><td className="tiny">{(c.filters || []).join(', ')}</td>
            <td><span className={`status-pill ${c.isActive !== false ? 'ok' : 'neutral'}`}>{c.isActive !== false ? 'active' : 'hidden'}</span></td>
            <td><button className="btn btn-ghost btn-sm" onClick={() => setEdit({ ...c, isActive: c.isActive !== false, filtersText: (c.filters || []).join(', ') })}>Edit</button></td></tr>
        ))}</tbody></table></div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.isNew ? 'New category' : 'Edit category'} footer={<><button className="btn btn-soft" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" onClick={save}>Save</button></>}>
        {edit && (
          <div className="stack gap-12">
            {edit.isNew && <div className="field"><label htmlFor="ct-s">Slug</label><input id="ct-s" className="input" value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: e.target.value.toLowerCase() })} placeholder="e.g. family" /></div>}
            <div className="grid-2"><div className="field"><label htmlFor="ct-n">Name</label><input id="ct-n" className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
              <div className="field"><label htmlFor="ct-e">Emoji</label><input id="ct-e" className="input" value={edit.emoji} onChange={(e) => setEdit({ ...edit, emoji: e.target.value })} /></div></div>
            <div className="field"><label htmlFor="ct-d">Description</label><input id="ct-d" className="input" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
            <div className="grid-2"><div className="field"><label htmlFor="ct-c">Color</label><input id="ct-c" className="input" type="color" value={edit.color} onChange={(e) => setEdit({ ...edit, color: e.target.value })} /></div>
              <div className="field"><label htmlFor="ct-f">Filters (comma separated)</label><input id="ct-f" className="input" value={edit.filtersText} onChange={(e) => setEdit({ ...edit, filtersText: e.target.value })} /></div></div>
            <div className="row between"><span className="small">Visible</span><Switch label="Visible" checked={edit.isActive} onChange={(v) => setEdit({ ...edit, isActive: v })} /></div>
            <div className="row between"><span className="small">Sensitive (content warnings on venting posts)</span><Switch label="Sensitive" checked={edit.sensitive} onChange={(v) => setEdit({ ...edit, sensitive: v })} /></div>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ---------- Prompts ----------
function Prompts() {
  const { data, err, reload } = useLoad('/admin/prompts');
  const { toast, error } = useToast();
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const [f, setF] = useState({ day: tomorrow, text: '' });
  const save = async (e) => { e.preventDefault(); try { await api.post('/admin/prompts', f); toast('Prompt scheduled'); setF({ ...f, text: '' }); reload(); } catch (er) { error(er); } };
  return (
    <div className="stack gap-12">
      <form className="card pad stack gap-8" onSubmit={save}>
        <h2 className="h-section">Schedule a daily prompt</h2>
        <div className="row gap-8 wrap"><input className="input" type="date" style={{ width: 170 }} value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} aria-label="Day" /><input className="input grow" maxLength={200} placeholder="What’s something small that made you smile this week?" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} aria-label="Prompt text" /><button className="btn btn-primary" disabled={f.text.trim().length < 5}>Save</button></div>
        <span className="tiny muted">If no prompt is scheduled for a day, one is picked automatically from the built-in list.</span>
      </form>
      {!data ? <Loading err={err} /> : data.items.map((p) => <div key={p.id} className="card pad row between gap-12"><span className="small">{p.text}</span><span className="tiny muted" style={{ flexShrink: 0 }}>{String(p.day).slice(0, 10)}</span></div>)}
    </div>
  );
}

// ---------- History ----------
function History() {
  const [cursor, setCursor] = useState(0);
  const { data, err } = useLoad(`/admin/actions?cursor=${cursor}`);
  if (!data) return <Loading err={err} />;
  return (
    <div className="stack gap-12">
      <div className="card table-wrap"><table className="table"><thead><tr><th>When</th><th>Action</th><th>By</th><th>Target</th><th>Reason</th></tr></thead>
        <tbody>{data.items.map((a) => <tr key={a.id}><td className="tiny">{timeAgo(a.createdAt)}</td><td><b className="small">{a.action.replace(/_/g, ' ')}</b></td><td className="small">{a.actor}</td><td className="small">{a.target ? `@${a.target}` : ''}{a.targetType ? ` ${a.targetType}` : ''}{a.community ? ` in ${a.community}` : ''}</td><td className="small">{a.reason}</td></tr>)}</tbody></table></div>
      <div className="row gap-8">{cursor > 0 && <button className="btn btn-soft btn-sm" onClick={() => setCursor(Math.max(0, cursor - 50))}>← Newer</button>}{data.nextCursor && <button className="btn btn-soft btn-sm" onClick={() => setCursor(data.nextCursor)}>Older →</button>}</div>
    </div>
  );
}

const BODIES = { '': Overview, reports: Reports, appeals: Appeals, support: SupportTickets, users: Users, daily: Daily, categories: Categories, prompts: Prompts, history: History };

export default function Admin() {
  const { user } = useAuth();
  const { section = '' } = useParams();
  if (!user || !['admin', 'moderator'].includes(user.role)) return <Navigate to="/" replace />;
  const Body = BODIES[section] || Overview;
  return (
    <main className="main-col wide">
      <div className="pad-x mb-16 row gap-10"><Icon name="shield" size={26} /><div><h1 className="h-page">Trust & Safety</h1><p className="tiny muted">Signed in as {user.role}. Everything you do here is logged.</p></div></div>
      <div className="settings-grid">
        <nav className="settings-nav pad-x" aria-label="Admin sections">
          {SECTIONS.map(([to, label, icon]) => <NavLink key={to} to={`/admin${to ? `/${to}` : ''}`} end className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon name={icon} size={18} /><span>{label}</span></NavLink>)}
        </nav>
        <div className="pad-x" style={{ minWidth: 0 }}><Body /></div>
      </div>
    </main>
  );
}
