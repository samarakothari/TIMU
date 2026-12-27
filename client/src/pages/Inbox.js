import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon';
import { Avatar, UserName, Empty, PageLoading, Tabs } from '../components/ui';
import { api, qs } from '../api/client';
import { getSocket } from '../api/socket';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';

/** Messages from the TIMU team: moderation decisions, warnings and support replies. */
export function Inbox() {
  const [d, setD] = useState(null);
  const { refreshInbox } = useRealtime();
  useEffect(() => { api.get('/inbox').then(setD).catch(() => setD({ system: [] })); }, []);
  useEffect(() => { if (d?.system?.some((m) => !m.read)) api.post('/inbox/system/read').then(refreshInbox).catch(() => {}); }, [d, refreshInbox]);
  return (
    <main className="main-col">
      <div className="pad-x" style={{ paddingTop: 8 }}>
        <h1 className="h-page">From TIMU</h1>
        <p className="muted small mt-4">Updates from our team about reports, appeals and your account. Looking for friends? They’re in <Link to="/chats" className="bold">Chats</Link>.</p>
      </div>
      <div className="pad-x mt-16">
        {!d ? <PageLoading /> : d.system.length ? (
          <div className="stack gap-8">
            {d.system.map((m) => (
              <div key={m.id} className="card card-pad">
                <div className="row gap-10"><span className="avatar" style={{ width: 36, height: 36, background: 'var(--grad)', color: '#fff', fontSize: 16 }}>t</span><div className="grow"><b>{m.title}</b><div className="tiny muted">TIMU Safety Team</div></div></div>
                <p className="small mt-12" style={{ whiteSpace: 'pre-wrap' }}>{m.body}</p>
                {m.actionId && <Link to="/settings/standing" className="btn btn-soft btn-sm mt-12">View account standing</Link>}
              </div>
            ))}
          </div>
        ) : <Empty emoji="📭" title="No letters from the office">Which is usually a very good sign.</Empty>}
      </div>
    </main>
  );
}

const NOTIF_TEXT = {
  follow: ['started following you', '👋'], follow_request: ['requested to follow you', '🔐'], follow_accept: ['accepted your follow request', '🤝'],
  reaction: ['reacted to your post', '✨'], comment_reaction: ['reacted to your comment', '✨'], comment: ['commented on your post', '💬'], reply: ['replied to your comment', '↩️'],
  mention: ['mentioned you', '@'],
  poll_ended: ['A poll you took part in has ended — see the results', '📊'], badge: ['You earned a badge', '🏅'], streak: ['Streak milestone', '🔥'], moderation: ['Update on your report', '🛡️'], system: ['Message from the TIMU team', '📬'],
};
const REACT_EMOJI = { fire: '🔥', funny: '😂', shook: '🤯', cringe: '😬', cry: '😭', relatable: '🫶', helpful: '💡', support: '🤗', interesting: '👀' };

function notifLink(n) {
  if (n.type === 'follow' || n.type === 'follow_accept') return n.actor?.username ? `/u/${n.actor.username}` : null;
  if (n.type === 'follow_request') return '/notifications?tab=requests';
  if (n.type === 'badge') return '/badges';
  if (n.type === 'system') return '/inbox';
  if (n.post) return `/p/${n.post.id}${n.commentId ? `#c-${n.commentId}` : ''}`;
  return null;
}

export function Notifications() {
  const { setUnread } = useRealtime();
  const { counts, setCounts } = useAuth();
  const { error } = useToast();
  const navigate = useNavigate();
  const [filter, setFilter] = useState(new URLSearchParams(window.location.search).get('tab') || 'all');
  const [items, setItems] = useState(null);
  const [next, setNext] = useState(null);
  const [requests, setRequests] = useState([]);
  const load = async (cursor = 0) => {
    const d = await api.get(`/notifications${qs({ filter: filter === 'requests' ? 'follows' : filter, cursor })}`);
    setItems((l) => (cursor ? [...l, ...d.items] : d.items));
    setNext(d.nextCursor);
  };
  useEffect(() => { setItems(null); load(0).catch(() => setItems([])); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);
  useEffect(() => { api.get('/me/follow-requests').then((d) => setRequests(d.items)).catch(() => {}); }, []);
  useEffect(() => {
    const s = getSocket();
    const onNew = (n) => setItems((l) => (l ? [n, ...l.filter((x) => x.id !== n.id)] : l));
    s.on('notification:new', onNew);
    return () => s.off('notification:new', onNew);
  }, []);
  const markAll = async () => { await api.post('/notifications/read'); setItems((l) => l.map((n) => ({ ...n, read: true }))); setUnread(0); };
  const open = async (n) => {
    if (!n.read) { api.post('/notifications/read', { ids: [n.id] }).catch(() => {}); setItems((l) => l.map((x) => (x.id === n.id ? { ...x, read: true } : x))); }
    const to = notifLink(n);
    if (to) navigate(to);
  };
  const respond = async (u, accept) => {
    try {
      await api.post(`/me/follow-requests/${u.id}`, { accept });
      setRequests((r) => r.filter((x) => x.id !== u.id));
      setCounts({ ...counts, follow_requests: Math.max(0, (counts.follow_requests || 1) - 1) });
    } catch (e) { error(e); }
  };
  const tabs = [['all', 'All'], ['mentions', 'Mentions'], ['replies', 'Comments'], ['reactions', 'Reactions'], ['follows', 'Follows'], ['system', 'Updates']].map(([key, label]) => ({ key, label }));
  return (
    <main className="main-col">
      <div className="pad-x row between" style={{ paddingTop: 8 }}>
        <h1 className="h-page">Notifications</h1>
        <div className="row gap-6"><button className="btn btn-ghost btn-sm" onClick={markAll}><Icon name="check" size={16} /> Mark all read</button><Link to="/settings/notifications" className="icon-btn sm" aria-label="Notification settings"><Icon name="settings" size={18} /></Link></div>
      </div>
      <div className="sticky-head pad-x mt-8"><Tabs tabs={tabs} value={filter} onChange={setFilter} layoutId="notiftab" /></div>
      {requests.length > 0 && (
        <div className="pad-x mt-12">
          <div className="card card-pad">
            <b className="small">Follow requests</b>
            {requests.map((u) => (
              <div key={u.id} className="person-row">
                <Link to={`/u/${u.username}`}><Avatar user={u} size={40} /></Link>
                <span className="grow"><b><UserName user={u} /></b><span className="tiny muted"> @{u.username}</span></span>
                <button className="btn btn-primary btn-sm" onClick={() => respond(u, true)}>Accept</button>
                <button className="btn btn-soft btn-sm" onClick={() => respond(u, false)}>Decline</button>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="pad-x mt-12">
        {!items ? <PageLoading /> : !items.length ? <Empty emoji="🔔" title="Nobody has noticed. Yet.">Reactions, replies, mentions and new followers turn up here.</Empty> : (
          <div className="card">
            {items.map((n) => {
              const [text, icon] = NOTIF_TEXT[n.type] || ['', '🔔'];
              const count = n.data?.count > 1 ? n.data.count - 1 : 0;
              const actorFirst = !['poll_ended', 'badge', 'moderation', 'system'].includes(n.type);
              return (
                <button key={n.id} className={`notif ${n.read ? '' : 'unread'}`} style={{ width: '100%', textAlign: 'left' }} onClick={() => open(n)}>
                  {n.actor && actorFirst ? <Avatar user={n.actor.anon ? { anon: true, displayName: n.actor.displayName, emoji: '👻', color: '#8b5cf6' } : n.actor} size={40} /> : <span className="ic">{n.type === 'badge' ? n.data?.emoji : icon}</span>}
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="txt">
                      {actorFirst ? <><b>{n.actor?.displayName || 'Someone'}</b>{count ? ` and ${count} other${count > 1 ? 's' : ''}` : ''} {text}{n.data?.kind && REACT_EMOJI[n.data.kind]}</>
                        : n.type === 'badge' ? <>New badge: <b>{n.data?.name}</b> — {n.data?.description}</>
                          : n.type === 'streak' ? <><b>{n.data?.days}-day streak!</b> You’re on fire 🔥</>
                          : n.type === 'moderation' ? <>{n.data?.message}</>
                            : n.type === 'system' ? <><b>{n.data?.title}</b></> : text}
                    </span>
                    {n.post && <span className="ex truncate" style={{ display: 'block' }}>{n.data?.excerpt ? `“${n.data.excerpt}”` : n.post.title}</span>}
                    {!n.post && n.data?.excerpt && <span className="ex truncate" style={{ display: 'block' }}>“{n.data.excerpt}”</span>}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {next != null && <button className="btn btn-soft btn-block mt-12" onClick={() => load(next)}>Load more</button>}
      </div>
    </main>
  );
}
