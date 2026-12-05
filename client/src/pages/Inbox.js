import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icon';
import { Avatar, UserName, Empty, PageLoading, Tabs, Menu, MenuItem, Spinner } from '../components/ui';
import ReportDialog from '../components/ReportDialog';
import { api, qs } from '../api/client';
import { getSocket } from '../api/socket';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';
import { timeAgo, fullDate, plural } from '../lib/format';

export function Inbox() {
  const [d, setD] = useState(null);
  const [tab, setTab] = useState('chats');
  const { refreshInbox } = useRealtime();
  useEffect(() => { api.get('/inbox').then(setD).catch(() => setD({ chats: [], system: [] })); }, []);
  useEffect(() => {
    if (tab === 'team' && d?.system?.some((m) => !m.read)) api.post('/inbox/system/read').then(refreshInbox).catch(() => {});
  }, [tab, d, refreshInbox]);
  const teamUnread = d?.system?.filter((m) => !m.read).length || 0;
  return (
    <main className="main-col">
      <div className="pad-x" style={{ paddingTop: 8 }}>
        <h1 className="h-page">Inbox</h1>
        <p className="muted small mt-4">Your community group chats and messages from the TIMU team. To keep everyone safe, TIMU has no private one-to-one messaging.</p>
      </div>
      <div className="sticky-head pad-x mt-12"><Tabs tabs={[{ key: 'chats', label: 'Community chats' }, { key: 'team', label: 'From TIMU', count: teamUnread }]} value={tab} onChange={setTab} layoutId="inboxtab" /></div>
      <div className="pad-x mt-12">
        {!d ? <PageLoading /> : tab === 'chats' ? (
          d.chats.length ? (
            <div className="card">
              {d.chats.map((c) => (
                <Link key={c.id} to={`/communities/${c.slug}/chat`} className="notif">
                  <span className="comm-icon" style={{ '--c': c.color, width: 48, height: 48, fontSize: 24, borderRadius: 14 }}>{c.emoji}</span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="row between"><b>{c.name}</b>{c.last && <span className="tiny muted">{timeAgo(c.last.created_at)}</span>}</span>
                    <span className={`small truncate ${c.unread ? 'bold' : 'muted'}`} style={{ display: 'block' }}>{c.last ? `${c.last.author}: ${c.last.body}` : 'No messages yet — say hi 👋'}</span>
                  </span>
                  {c.unread > 0 && <span className="count">{c.unread > 99 ? '99+' : c.unread}</span>}
                </Link>
              ))}
            </div>
          ) : <Empty emoji="💬" title="No group chats yet" action={<Link to="/communities" className="btn btn-primary">Find communities</Link>}>Join a community to chat with its members in real time.</Empty>
        ) : (
          d.system.length ? (
            <div className="stack gap-8">
              {d.system.map((m) => (
                <div key={m.id} className="card card-pad">
                  <div className="row gap-10"><span className="avatar" style={{ width: 36, height: 36, background: 'var(--grad)', color: '#fff', fontSize: 16 }}>t</span><div className="grow"><b>{m.title}</b><div className="tiny muted">TIMU Safety Team · {fullDate(m.createdAt)}</div></div></div>
                  <p className="small mt-12" style={{ whiteSpace: 'pre-wrap' }}>{m.body}</p>
                  {m.actionId && <Link to="/settings/standing" className="btn btn-soft btn-sm mt-12">View account standing</Link>}
                </div>
              ))}
            </div>
          ) : <Empty emoji="📭" title="Nothing from the team">Updates about reports, appeals and your account will show up here.</Empty>
        )}
      </div>
    </main>
  );
}

const dayLabel = (d) => {
  const date = new Date(d);
  const today = new Date();
  const y = new Date(Date.now() - 864e5);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === y.toDateString()) return 'Yesterday';
  return date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
};

export function ChatRoom() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { error, toast } = useToast();
  const { refreshInbox } = useRealtime();
  const navigate = useNavigate();
  const [c, setC] = useState(null);
  const [msgs, setMsgs] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);
  const [err, setErr] = useState(null);
  const log = useRef(null);
  const stick = useRef(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { community } = await api.get(`/communities/${slug}`);
        if (!alive) return;
        setC(community);
        const d = await api.get(`/communities/${slug}/chat`);
        if (!alive) return;
        setMsgs(d.items); setHasMore(d.hasMore);
        refreshInbox();
      } catch (e) { setErr(e); }
    })();
    return () => { alive = false; };
  }, [slug, refreshInbox]);

  useEffect(() => {
    if (!c) return undefined;
    const s = getSocket();
    const join = () => s.emit('chat:join', c.id, () => {});
    join();
    s.on('connect', join);
    const onMsg = (m) => {
      if (m.communityId !== c.id) return;
      setMsgs((list) => (list?.some((x) => x.id === m.id) ? list : [...(list || []), m]));
      api.post(`/communities/${slug}/chat/read`).catch(() => {});
    };
    const onRemoved = ({ id }) => setMsgs((list) => list?.map((m) => (m.id === id ? { ...m, body: null, status: 'removed' } : m)));
    s.on('chat:message', onMsg);
    s.on('chat:removed', onRemoved);
    return () => { s.emit('chat:leave', c.id); s.off('connect', join); s.off('chat:message', onMsg); s.off('chat:removed', onRemoved); };
  }, [c, slug]);

  useLayoutEffect(() => { if (stick.current && log.current) log.current.scrollTop = log.current.scrollHeight; }, [msgs]);

  const loadOlder = async () => {
    const first = msgs[0];
    const el = log.current;
    const h = el.scrollHeight;
    const d = await api.get(`/communities/${slug}/chat${qs({ before: first.createdAt })}`);
    stick.current = false;
    setMsgs((list) => [...d.items, ...list]);
    setHasMore(d.hasMore);
    requestAnimationFrame(() => { el.scrollTop = el.scrollHeight - h; });
  };
  const send = async (e) => {
    e?.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    stick.current = true;
    try {
      const r = await api.post(`/communities/${slug}/chat`, { body });
      setMsgs((list) => (list.some((x) => x.id === r.message.id) ? list : [...list, r.message]));
      setBody('');
    } catch (e2) { error(e2); } finally { setBusy(false); }
  };
  const del = async (m) => { try { await api.del(`/communities/${slug}/chat/${m.id}`); setMsgs((l) => l.filter((x) => x.id !== m.id)); } catch (e) { error(e); } };
  const modRemove = async (m) => { try { await api.post(`/communities/${slug}/remove`, { type: 'chat_message', id: m.id, reason: 'Breaks community rules' }); toast('Message removed'); } catch (e) { error(e); } };

  if (err) return <main className="main-col"><Empty emoji="🔒" title="You can’t see this chat" action={<Link to={`/communities/${slug}`} className="btn btn-primary">Go to community</Link>}>{err.message}</Empty></main>;
  if (!c || !msgs) return <main className="main-col"><PageLoading /></main>;

  let lastDay = null;
  let lastAuthor = null;
  return (
    <main className="main-col">
      <div className="chat pad-x">
        <div className="chat-head">
          <button className="icon-btn" onClick={() => navigate(-1)} aria-label="Back"><Icon name="left" /></button>
          <span className="comm-icon" style={{ '--c': c.color, width: 40, height: 40, fontSize: 20, borderRadius: 12 }}>{c.emoji}</span>
          <div className="grow"><Link to={`/communities/${slug}`} className="bold">{c.name}</Link><div className="tiny muted">{plural(c.memberCount, 'member')} · group chat</div></div>
        </div>
        <div className="chat-log" ref={log} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
          {hasMore && <button className="btn btn-soft btn-sm" style={{ alignSelf: 'center' }} onClick={loadOlder}>Load earlier messages</button>}
          <div className="notice info" style={{ alignSelf: 'center', maxWidth: 440, marginBottom: 10 }}><Icon name="shield" size={18} /><span className="tiny">This is a public group chat for members. Keep it kind, don’t share contact details, and report anything that feels off.</span></div>
          {msgs.map((m) => {
            const day = dayLabel(m.createdAt);
            const showDay = day !== lastDay;
            const me = m.author?.id === user?.id;
            const cont = !showDay && lastAuthor === m.author?.id;
            lastDay = day; lastAuthor = m.author?.id;
            return (
              <React.Fragment key={m.id}>
                {showDay && <div className="chat-day">{day}</div>}
                {!me && !cont && <div className="msg"><span className="who"><UserName user={m.author} /></span></div>}
                <div className={`msg ${me ? 'me' : ''} ${cont ? 'cont' : ''}`}>
                  {!me && (cont ? <span style={{ width: 32, flexShrink: 0 }} /> : <Avatar user={m.author} size={32} />)}
                  <div className={`bubble ${m.body ? '' : 'removed'}`} title={fullDate(m.createdAt)}>{m.body || 'Message removed'}</div>
                  {m.body && (
                    <Menu trigger={<button className="icon-btn sm" aria-label="Message options" style={{ opacity: 0.6 }}><Icon name="more" size={16} /></button>} width={190}>
                      {me && <MenuItem icon="trash" danger onClick={() => del(m)}>Delete</MenuItem>}
                      {!me && <MenuItem icon="flag" danger onClick={() => setReport(m)}>Report message</MenuItem>}
                      {!me && c.canModerate && <MenuItem icon="shield" danger onClick={() => modRemove(m)}>Remove (mod)</MenuItem>}
                      {!me && m.author && <MenuItem icon="user" to={`/u/${m.author.username}`}>View profile</MenuItem>}
                    </Menu>
                  )}
                </div>
              </React.Fragment>
            );
          })}
          {!msgs.length && <Empty emoji="👋" title="Start the conversation">Say hi to the community.</Empty>}
        </div>
        {user?.status === 'suspended' ? <div className="notice warn">Your account is suspended, so you can’t send messages right now.</div> : (
          <form className="chat-input" onSubmit={send}>
            <textarea rows={1} value={body} maxLength={500} placeholder={`Message ${c.name}`} aria-label="Message"
              onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(e); }} />
            <button className="btn btn-primary" style={{ width: 44, padding: 0, borderRadius: '50%' }} disabled={!body.trim() || busy} aria-label="Send">{busy ? <Spinner size={16} /> : <Icon name="send" size={18} />}</button>
          </form>
        )}
      </div>
      <ReportDialog open={!!report} onClose={() => setReport(null)} targetType="chat_message" targetId={report?.id} label="message" />
    </main>
  );
}

const NOTIF_TEXT = {
  follow: ['started following you', '👋'], follow_request: ['requested to follow you', '🔐'], follow_accept: ['accepted your follow request', '🤝'],
  reaction: ['reacted to your post', '✨'], comment_reaction: ['reacted to your comment', '✨'], comment: ['commented on your post', '💬'], reply: ['replied to your comment', '↩️'],
  mention: ['mentioned you', '@'], chat_mention: ['mentioned you in', '💬'], community_post: ['posted in', '📝'], community_join: ['joined', '🌱'], community_role: ['made you a moderator of', '🛡️'],
  poll_ended: ['A poll you took part in has ended — see the results', '📊'], badge: ['You earned a badge', '🏅'], streak: ['Streak milestone', '🔥'], moderation: ['Update on your report', '🛡️'], system: ['Message from the TIMU team', '📬'],
};
const REACT_EMOJI = { fire: '🔥', funny: '😂', shook: '🤯', cringe: '😬', cry: '😭', relatable: '🫶', helpful: '💡', support: '🤗', interesting: '👀' };

function notifLink(n) {
  if (n.type === 'follow' || n.type === 'follow_accept') return n.actor?.username ? `/u/${n.actor.username}` : null;
  if (n.type === 'follow_request') return '/notifications?tab=requests';
  if (n.type === 'chat_mention') return n.community ? `/communities/${n.community.slug}/chat` : null;
  if (['community_join', 'community_role'].includes(n.type)) return n.community ? `/communities/${n.community.slug}` : null;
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
  const tabs = [['all', 'All'], ['mentions', 'Mentions'], ['replies', 'Comments'], ['reactions', 'Reactions'], ['follows', 'Follows'], ['community', 'Communities'], ['system', 'Updates']].map(([key, label]) => ({ key, label }));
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
        {!items ? <PageLoading /> : !items.length ? <Empty emoji="🔔" title="You’re all caught up">When people react, reply, mention or follow you, you’ll see it here.</Empty> : (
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
                      {actorFirst ? <><b>{n.actor?.displayName || 'Someone'}</b>{count ? ` and ${count} other${count > 1 ? 's' : ''}` : ''} {text}{n.community && ['chat_mention', 'community_post', 'community_join', 'community_role'].includes(n.type) ? <> <b>{n.community.emoji} {n.community.name}</b></> : ''} {n.data?.kind && REACT_EMOJI[n.data.kind]}</>
                        : n.type === 'badge' ? <>New badge: <b>{n.data?.name}</b> — {n.data?.description}</>
                          : n.type === 'streak' ? <><b>{n.data?.days}-day streak!</b> You’re on fire 🔥</>
                          : n.type === 'moderation' ? <>{n.data?.message}</>
                            : n.type === 'system' ? <><b>{n.data?.title}</b></> : text}
                    </span>
                    {n.post && <span className="ex truncate" style={{ display: 'block' }}>{n.data?.excerpt ? `“${n.data.excerpt}”` : n.post.title}</span>}
                    {!n.post && n.data?.excerpt && <span className="ex truncate" style={{ display: 'block' }}>“{n.data.excerpt}”</span>}
                    <span className="tiny muted">{timeAgo(n.createdAt)}</span>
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
