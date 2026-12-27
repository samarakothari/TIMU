import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import Icon from '../components/Icon';
import { Avatar, CrisisCard, Empty, Menu, MenuItem, MenuSep, Modal, PageLoading, Spinner, UserName, useConfirm } from '../components/ui';
import { PersonLine, usePeople } from '../components/ShareSheet';
import { AnswerCard, TimuCard } from '../components/SharedCard';
import ReportDialog from '../components/ReportDialog';
import { api, qs } from '../api/client';
import { getSocket } from '../api/socket';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { useToast } from '../context/ToastContext';
import { fullDate, timeAgo } from '../lib/format';

const OPENERS = ['So. Today I messed up.', 'You will not believe what I just did', 'Rate my mess-up out of 10'];

/** Chats: the list on the left and the open chat on the right (one at a time on phones). */
export default function Chats() {
  const { id } = useParams();
  return (
    <main className={`main-col wide chats ${id ? 'has-thread' : ''}`}>
      <ChatList activeId={id} />
      {id ? <Thread key={id} id={id} /> : (
        <section className="thread thread-none"><Empty emoji="🫖" title="Pick a chat, spill the tea">Or search a username and start a new one. The best chats begin with “so today I messed up”.</Empty></section>
      )}
    </main>
  );
}

function ChatRow({ c, active, onClick }) {
  const typing = c.typing;
  return (
    <Link to={`/chats/${c.id}`} className={`chat-row ${active ? 'on' : ''} ${c.unread ? 'unread' : ''}`} onClick={onClick}>
      <Avatar user={c.other} size={48} />
      <span className="grow" style={{ minWidth: 0 }}>
        <span className="row between gap-8"><b className="truncate">{c.other.deleted ? 'Deleted account' : c.other.displayName}</b>{c.last && <span className="tiny muted" style={{ flexShrink: 0 }}>{timeAgo(c.last.at)}</span>}</span>
        <span className="row between gap-8"><span className="small truncate prev">{typing ? 'typing…' : <>{c.last?.mine && 'You: '}{c.last?.preview}</>}</span>{c.unread > 0 && <span className="count">{c.unread > 99 ? '99+' : c.unread}</span>}</span>
      </span>
    </Link>
  );
}

function ChatList({ activeId }) {
  const { inboxUnread } = useRealtime();
  const { error } = useToast();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [d, setD] = useState(null);
  const [failed, setFailed] = useState(false);
  const [opening, setOpening] = useState(null);
  const input = useRef(null);
  const term = q.trim();
  const { people } = usePeople(q, true);
  const seq = useRef(0);
  const load = useCallback(() => {
    const n = ++seq.current;
    return api.get(`/chats${qs({ q: term })}`).then((x) => { if (n === seq.current) { setD(x); setFailed(false); } }).catch(() => { if (n === seq.current) setFailed(true); });
  }, [term]);
  useEffect(() => { const t = setTimeout(load, term ? 180 : 0); return () => clearTimeout(t); }, [load, term]);
  // Any change to any chat re-reads the list, so order, previews and unread counts always match the server.
  useEffect(() => {
    const s = getSocket();
    const evs = ['dm:message', 'dm:chat', 'dm:removed', 'dm:unread', 'connect'];
    let t;
    const soon = () => { clearTimeout(t); t = setTimeout(load, 120); };
    evs.forEach((e) => s.on(e, soon));
    window.addEventListener('timu:chats', soon);
    return () => { clearTimeout(t); evs.forEach((e) => s.off(e, soon)); window.removeEventListener('timu:chats', soon); };
  }, [load]);
  const start = async (p) => {
    setOpening(p.username);
    try { const r = await api.post(`/chats/with/${encodeURIComponent(p.username)}`); setQ(''); navigate(`/chats/${r.chat.id}`); } catch (e) { error(e); } finally { setOpening(null); }
  };
  const inList = new Set([...(d?.chats || []), ...(d?.requests || [])].map((c) => c.other.username));
  const newPeople = (people || []).filter((p) => !inList.has(p.username));
  const nothing = d && !d.chats.length && !d.requests.length;
  return (
    <section className="chat-side" aria-label="Your chats">
      <div className="row between pad-x">
        <h1 className="h-page">Chats</h1>
        <button className="btn btn-primary btn-sm" onClick={() => input.current?.focus()}><Icon name="plus" size={16} /> New chat</button>
      </div>
      <div className="pad-x mt-12">
        <label className="search-field">
          <Icon name="search" size={18} />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats or any username" aria-label="Search chats or find people by username" autoCapitalize="none" autoCorrect="off" spellCheck="false" />
          {q && <button type="button" className="icon-btn sm" onClick={() => setQ('')} aria-label="Clear search"><Icon name="x" size={15} /></button>}
        </label>
      </div>
      <div className="chat-rows">
        {!d ? (failed ? <Empty emoji="📡" title="Your chats are stuck in traffic" action={<button className="btn btn-soft" onClick={load}>Try again</button>} /> : <PageLoading />) : (
          <>
            {!term && inboxUnread > 0 && <Link to="/inbox" className="chat-row unread"><span className="avatar team-av">t</span><span className="grow"><b>TIMU team</b><span className="small prev" style={{ display: 'block' }}>You have a message from us</span></span><span className="count">{inboxUnread}</span></Link>}
            {d.requests.length > 0 && <div className="eyebrow side-label">Message requests</div>}
            {d.requests.map((c) => <ChatRow key={c.id} c={c} active={c.id === activeId} />)}
            {(d.requests.length > 0 || term) && d.chats.length > 0 && <div className="eyebrow side-label">Chats</div>}
            {d.chats.map((c) => <ChatRow key={c.id} c={c} active={c.id === activeId} />)}
            {newPeople.length > 0 && (term || nothing) && (
              <>
                <div className="eyebrow side-label">{term ? 'Start a chat' : 'People you know'}</div>
                {newPeople.map((p) => <PersonLine key={p.username} person={p} disabled={!!opening} onClick={() => start(p)} right={opening === p.username ? <Spinner size={18} /> : <Icon name="chat" size={19} />} />)}
              </>
            )}
            {term && people && nothing && !newPeople.length && <Empty emoji="🔦" title={`No sign of “${term}”`}>Some people hide from search. If you know their whole username, type all of it and they’ll appear.</Empty>}
            {!term && nothing && !newPeople.length && <Empty emoji="🦗" title="It’s so quiet you can hear your last mess-up" action={<Link to="/timus" className="btn btn-primary">Find a TIMU to send</Link>}>Search a friend’s username above, or send them a TIMU that is obviously about them.</Empty>}
          </>
        )}
      </div>
    </section>
  );
}

const dayOf = (d) => new Date(d).toDateString();
function dayLabel(d) {
  const day = dayOf(d);
  if (day === new Date().toDateString()) return 'Today';
  if (day === new Date(Date.now() - 864e5).toDateString()) return 'Yesterday';
  return new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}
const clock = (d) => new Date(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

function Thread({ id }) {
  const { user } = useAuth();
  const { toast, error } = useToast();
  const { setActiveChat } = useRealtime();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [chat, setChat] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [older, setOlder] = useState(false);
  const [err, setErr] = useState(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState(false);
  const [report, setReport] = useState(null);
  const [support, setSupport] = useState(null);
  const log = useRef(null);
  const box = useRef(null);
  const stick = useRef(true);
  const keep = useRef(null);
  const lastTyped = useRef(0);
  const typingTimer = useRef(null);

  const read = useCallback(() => { if (!document.hidden) api.post(`/chats/${id}/read`).catch(() => {}); }, [id]);
  const load = useCallback(() => api.get(`/chats/${id}`).then((d) => {
    setChat(d.chat);
    setMsgs((old) => { const first = d.items[0]?.createdAt; return [...(d.hasMore ? old.filter((m) => m.createdAt < first) : []), ...d.items]; });
    setHasMore((h) => h || d.hasMore);
    read();
  }), [id, read]);

  useEffect(() => { load().catch(setErr); }, [load]);
  useEffect(() => { setActiveChat(id); return () => setActiveChat(null); }, [id, setActiveChat]);
  useEffect(() => {
    const s = getSocket();
    const onMsg = ({ message, chat: c }) => {
      if (message.conversationId !== id) return;
      setMsgs((l) => (l.some((m) => m.id === message.id) ? l : [...l, message]));
      setChat(c);
      if (!message.mine) { setTyping(false); read(); }
    };
    const onChat = (c) => { if (c.id === id) setChat(c); };
    const onRemoved = (r) => setMsgs((l) => l.map((m) => (m.id === r.id ? { ...m, status: r.status, body: '', post: null, answer: null } : m)));
    const onTyping = (t) => {
      if (t.conversationId !== id) return;
      setTyping(true);
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTyping(false), 4000);
    };
    // Catch up on anything missed while the connection was down or the tab was asleep.
    const catchUp = () => load().catch(() => {});
    const onShow = () => { if (!document.hidden) catchUp(); };
    s.on('dm:message', onMsg); s.on('dm:chat', onChat); s.on('dm:removed', onRemoved); s.on('dm:typing', onTyping); s.on('connect', catchUp);
    document.addEventListener('visibilitychange', onShow);
    return () => {
      s.off('dm:message', onMsg); s.off('dm:chat', onChat); s.off('dm:removed', onRemoved); s.off('dm:typing', onTyping); s.off('connect', catchUp);
      document.removeEventListener('visibilitychange', onShow); clearTimeout(typingTimer.current);
    };
  }, [id, load, read]);

  useLayoutEffect(() => {
    const el = log.current;
    if (!el) return;
    if (keep.current != null) { el.scrollTop = el.scrollHeight - keep.current; keep.current = null; } else if (stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs, typing, chat?.state]);
  useLayoutEffect(() => { const el = box.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 120)}px`; } }, [body]);

  const loadOlder = async () => {
    setOlder(true);
    try {
      const d = await api.get(`/chats/${id}${qs({ before: msgs[0].id })}`);
      keep.current = log.current.scrollHeight - log.current.scrollTop;
      setMsgs((l) => [...d.items, ...l]);
      setHasMore(d.hasMore);
    } catch (e) { error(e); } finally { setOlder(false); }
  };
  const send = async (text) => {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    stick.current = true;
    try {
      const r = await api.post(`/chats/${id}/messages`, { body: value });
      setBody('');
      setMsgs((l) => (l.some((m) => m.id === r.message.id) ? l : [...l, r.message]));
      setChat(r.chat);
      if (r.support) setSupport(r.support);
    } catch (e) { error(e); } finally { setBusy(false); box.current?.focus(); }
  };
  const type = (v) => {
    setBody(v);
    if (chat.state === 'active' && v && Date.now() - lastTyped.current > 2000) { lastTyped.current = Date.now(); getSocket().emit('dm:typing', id); }
  };
  const answer = async (accept) => {
    try {
      const r = await api.post(`/chats/${id}/request`, { accept });
      window.dispatchEvent(new Event('timu:chats'));
      if (accept) setChat(r.chat || { ...chat, state: 'active' }); else { toast('Request declined. They won’t be told.'); navigate('/chats'); }
    } catch (e) { error(e); }
  };
  const del = async (m) => {
    if (!(await confirm({ title: 'Delete this message?', body: 'It disappears for both of you.', confirmLabel: 'Delete', danger: true }))) return;
    try { await api.del(`/chats/${id}/messages/${m.id}`); setMsgs((l) => l.map((x) => (x.id === m.id ? { ...x, status: 'deleted', body: '', post: null, answer: null } : x))); } catch (e) { error(e); }
  };
  const clear = async () => {
    if (!(await confirm({ title: 'Clear this chat?', body: 'It’s cleared for you only. They keep their copy.', confirmLabel: 'Clear', danger: true }))) return;
    try { await api.del(`/chats/${id}`); window.dispatchEvent(new Event('timu:chats')); navigate('/chats'); } catch (e) { error(e); }
  };
  const block = async () => {
    const undo = chat.blocked;
    if (!undo && !(await confirm({ title: `Block @${chat.other.username}?`, body: 'Neither of you can message the other, and they won’t be told.', confirmLabel: 'Block', danger: true }))) return;
    try {
      await api[undo ? 'del' : 'post'](`/users/${chat.other.username}/block`);
      toast(undo ? 'Unblocked' : 'Blocked');
      window.dispatchEvent(new Event('timu:chats'));
      if (undo) load().catch(() => {}); else navigate('/chats');
    } catch (e) { error(e); }
  };

  if (err) return <section className="thread"><Empty emoji="🕳️" title="This chat isn’t here" action={<Link to="/chats" className="btn btn-primary">Back to your chats</Link>}>{err.message}</Empty></section>;
  if (!chat) return <section className="thread"><PageLoading /></section>;
  const o = chat.other;
  const first = o.displayName?.split(' ')[0];
  const lastMine = [...msgs].reverse().find((m) => m.mine);
  const waiting = chat.state === 'request_out';
  return (
    <section className="thread" aria-label={`Chat with ${o.displayName}`}>
      <header className="chat-head">
        <Link to="/chats" className="icon-btn thread-back" aria-label="Back to chats"><Icon name="left" /></Link>
        <Avatar user={o} size={40} />
        <div className="grow" style={{ minWidth: 0 }}><b><UserName user={o} link={!o.deleted} /></b>{!o.deleted && <div className="tiny muted truncate">@{o.username}</div>}</div>
        <Menu trigger={<button className="icon-btn" aria-label="Chat options"><Icon name="more" size={20} /></button>}>
          {!o.deleted && <MenuItem icon="user" to={`/u/${o.username}`}>View profile</MenuItem>}
          <MenuItem icon="trash" onClick={clear}>Clear chat</MenuItem>
          {!o.deleted && <><MenuSep /><MenuItem icon="block" danger onClick={block}>{chat.blocked ? 'Unblock' : 'Block'}</MenuItem><MenuItem icon="flag" danger onClick={() => setReport({ type: 'user', id: o.id })}>Report person</MenuItem></>}
        </Menu>
      </header>

      <div className="chat-log" ref={log} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }}>
        {hasMore && <button className="btn btn-soft btn-sm" style={{ alignSelf: 'center', marginBottom: 8 }} disabled={older} onClick={loadOlder}>{older ? 'Digging…' : 'Earlier messages'}</button>}
        {!msgs.length && (
          <div className="thread-start">
            <Avatar user={o} size={72} />
            <b>{o.displayName}</b><span className="small muted">@{o.username}</span>
            <p className="small muted">No messages yet. Someone has to go first, and they’re pretending to be busy.</p>
            {chat.canSend && <div className="openers">{OPENERS.map((t) => <button key={t} className="chip" onClick={() => { setBody(t); box.current?.focus(); }}>{t}</button>)}</div>}
          </div>
        )}
        {msgs.map((m, i) => {
          const prev = msgs[i - 1];
          const next = msgs[i + 1];
          const newDay = !prev || dayOf(prev.createdAt) !== dayOf(m.createdAt);
          const endOfRun = !next || next.mine !== m.mine || dayOf(next.createdAt) !== dayOf(m.createdAt) || new Date(next.createdAt) - new Date(m.createdAt) > 5 * 6e4;
          const gone = m.status !== 'published';
          return (
            <React.Fragment key={m.id}>
              {newDay && <div className="chat-day">{dayLabel(m.createdAt)}</div>}
              <motion.div className={`msg ${m.mine ? 'me' : ''} ${endOfRun ? 'end' : ''}`} initial={i === msgs.length - 1 ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }}>
                {!m.mine && (endOfRun ? <Avatar user={o} size={28} /> : <span className="av-gap" />)}
                <div className="msg-stack" title={fullDate(m.createdAt)}>
                  {gone ? <div className="bubble removed">{m.status === 'deleted' ? 'Message deleted' : 'Removed by moderators'}</div> : (
                    <>
                      {m.kind === 'post' && <TimuCard post={m.post} />}
                      {m.kind === 'answer' && <AnswerCard answer={m.answer} />}
                      {m.body && <div className="bubble"><span className="sr-only">{m.mine ? 'You' : o.displayName}: </span>{m.body}</div>}
                    </>
                  )}
                </div>
                {!gone && (
                  <Menu width={190} trigger={<button className="icon-btn sm msg-more" aria-label="Message options"><Icon name="more" size={15} /></button>}>
                    {m.body && <MenuItem icon="file" onClick={() => { navigator.clipboard?.writeText(m.body); toast('Copied'); }}>Copy text</MenuItem>}
                    {m.mine ? <MenuItem icon="trash" danger onClick={() => del(m)}>Delete</MenuItem> : <MenuItem icon="flag" danger onClick={() => setReport({ type: 'dm_message', id: m.id })}>Report message</MenuItem>}
                  </Menu>
                )}
              </motion.div>
              {endOfRun && <div className={`msg-time ${m.mine ? 'me' : ''}`}>{clock(m.createdAt)}{waiting && m === lastMine ? ' · waiting for them to accept' : ''}</div>}
            </React.Fragment>
          );
        })}
        {typing && <div className="msg end"><Avatar user={o} size={28} /><div className="bubble typing" aria-label={`${first} is typing`}><i /><i /><i /></div></div>}
      </div>

      {chat.state === 'request_in' && (
        <div className="request-bar">
          <b>{o.displayName} wants to chat</b>
          <p className="small muted">They can’t see that you’ve read this. Replying also accepts.</p>
          <div className="row gap-8 wrap"><button className="btn btn-primary btn-sm" onClick={() => answer(true)}>Accept</button><button className="btn btn-soft btn-sm" onClick={() => answer(false)}>Decline</button><button className="btn btn-danger-soft btn-sm" onClick={block}>Block</button></div>
        </div>
      )}
      {user?.status === 'suspended' ? <div className="notice warn thread-note">Your account is suspended, so you can’t send messages right now.</div>
        : !chat.canSend ? <div className="notice info thread-note"><Icon name="lock" size={17} /><span>{chat.blocked ? 'You blocked this person. Unblock them to chat again.' : 'This chat is closed. You can still read it.'}</span></div> : (
          <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(body); }}>
            <Link to="/timus" className="icon-btn" aria-label="Find a TIMU to send" title="Find a TIMU to send"><Icon name="ghost" size={22} /></Link>
            <textarea ref={box} rows={1} value={body} maxLength={1000} placeholder={`Message ${first}`} aria-label="Message" enterKeyHint="send"
              onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(body); } }} />
            <button className="btn btn-primary send-btn" disabled={!body.trim() || busy} aria-label="Send">{busy ? <Spinner size={16} /> : <Icon name="send" size={18} />}</button>
          </form>
        )}
      <ReportDialog open={!!report} onClose={() => setReport(null)} targetType={report?.type || 'dm_message'} targetId={report?.id} label={report?.type === 'user' ? 'profile' : 'message'} />
      <Modal open={!!support} onClose={() => setSupport(null)} title="We’re here for you">{support && <CrisisCard resources={support} />}</Modal>
    </section>
  );
}
