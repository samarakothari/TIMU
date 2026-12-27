import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon';
import { Avatar, UserName, Switch, PageLoading, Modal, useConfirm, Empty } from '../components/ui';
import { api, API_BASE } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../context/ThemeContext';
import { NOTIF_PREFS } from '../lib/constants';
import { fullDate, timeAgo } from '../lib/format';

const SECTIONS = [
  ['/settings', 'Account', 'user'],
  ['/settings/privacy', 'Privacy & safety', 'lock'],
  ['/settings/notifications', 'Notifications', 'bell'],
  ['/settings/appearance', 'Appearance & streaks', 'sun'],
  ['/settings/standing', 'Account standing', 'shield'],
];

function Row({ title, hint, children }) {
  return (
    <div className="row between gap-16" style={{ padding: '14px 0', borderBottom: '1px solid var(--line)' }}>
      <div className="stack gap-4" style={{ minWidth: 0 }}><b style={{ fontSize: 14.5 }}>{title}</b>{hint && <span className="small muted">{hint}</span>}</div>
      <div style={{ flexShrink: 0 }}>{children}</div>
    </div>
  );
}

function useSettingsSaver() {
  const { setUser } = useAuth();
  const { toast, error } = useToast();
  return async (patch, msg = 'Saved') => {
    try { const r = await api.patch('/me/settings', patch); setUser(r.user); toast(msg); return true; } catch (e) { error(e); return false; }
  };
}

function Account() {
  const { user, logout } = useAuth();
  const { toast, error } = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [pw, setPw] = useState({ current: '', next: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [sessions, setSessions] = useState(null);
  const [del, setDel] = useState(false);
  const [delPw, setDelPw] = useState('');
  const [delBusy, setDelBusy] = useState(false);
  useEffect(() => { api.get('/auth/sessions').then((d) => setSessions(d.sessions)).catch(() => setSessions([])); }, []);

  const changePw = async (e) => {
    e.preventDefault();
    setPwBusy(true);
    try { await api.post('/auth/password', pw); setPw({ current: '', next: '' }); toast('Password changed. Other devices were signed out.'); api.get('/auth/sessions').then((d) => setSessions(d.sessions)); } catch (er) { error(er); } finally { setPwBusy(false); }
  };
  const logoutAll = async () => {
    if (!(await confirm({ title: 'Sign out everywhere?', body: 'You’ll be signed out on every device, including this one.', confirmLabel: 'Sign out everywhere' }))) return;
    try { await api.post('/auth/logout-all'); await logout(); navigate('/login'); } catch (e) { error(e); }
  };
  const deleteAccount = async () => {
    setDelBusy(true);
    try { await api.del('/auth/account', { password: delPw }); await logout(); navigate('/'); toast('Your account was deleted. Take care 💜'); } catch (e) { error(e); } finally { setDelBusy(false); }
  };

  return (
    <div className="stack gap-20">
      <section className="card pad">
        <h2 className="h-section">Your account</h2>
        <Row title="Email" hint="Only you can see this.">{user.email}</Row>
        <Row title="Profile" hint="Name, username, bio and photo."><Link className="btn btn-soft btn-sm" to={`/u/${user.username}`}>Edit on profile</Link></Row>
        {user.isMinor && <div className="notice info mt-12"><Icon name="shield" size={18} /><span>Because you’re under 18, your account started private and hidden from search. You can change this below, but we recommend keeping it.</span></div>}
      </section>

      <section className="card pad">
        <h2 className="h-section">Change password</h2>
        <form className="stack gap-12 mt-12" onSubmit={changePw}>
          <div className="field"><label htmlFor="pw-c">Current password</label><input id="pw-c" className="input" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required /></div>
          <div className="field"><label htmlFor="pw-n">New password</label><input id="pw-n" className="input" type="password" autoComplete="new-password" minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required /><span className="hint">At least 8 characters.</span></div>
          <div><button className="btn btn-primary" disabled={pwBusy}>{pwBusy ? 'Saving…' : 'Update password'}</button></div>
        </form>
      </section>

      <section className="card pad">
        <div className="row between"><h2 className="h-section">Where you’re signed in</h2><button className="btn btn-soft btn-sm" onClick={logoutAll}><Icon name="logout" size={16} /> Sign out everywhere</button></div>
        {!sessions ? <PageLoading /> : sessions.map((s, i) => (
          <div key={i} className="row gap-12" style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
            <Icon name="globe" size={20} />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="truncate small"><b>{describeAgent(s.userAgent)}</b> {s.current && <span className="status-pill ok">This device</span>}</div>
              <div className="tiny muted">Active {timeAgo(s.lastSeenAt)} · signed in {fullDate(s.createdAt)}</div>
            </div>
          </div>
        ))}
      </section>

      <section className="card pad">
        <h2 className="h-section">Your data</h2>
        <Row title="Download your data" hint="A copy of your posts, comments, reactions, follows and the messages you sent.">
          <a className="btn btn-soft btn-sm" href={`${API_BASE}/api/me/export`} download><Icon name="download" size={16} /> Download</a>
        </Row>
        <Row title="Delete account" hint="Permanently deletes your profile and everything you’ve posted. This can’t be undone.">
          <button className="btn btn-danger btn-sm" onClick={() => setDel(true)}>Delete…</button>
        </Row>
      </section>

      <Modal open={del} onClose={() => setDel(false)} title="Delete your account?" footer={<><button className="btn btn-soft" onClick={() => setDel(false)}>Cancel</button><button className="btn btn-danger" disabled={!delPw || delBusy} onClick={deleteAccount}>{delBusy ? 'Deleting…' : 'Delete forever'}</button></>}>
        <p className="muted">Your posts, comments and profile will be removed. Records of safety decisions are kept as required to keep TIMU safe. Enter your password to confirm.</p>
        <div className="field mt-12"><label htmlFor="del-pw">Password</label><input id="del-pw" className="input" type="password" value={delPw} onChange={(e) => setDelPw(e.target.value)} /></div>
      </Modal>
    </div>
  );
}

function describeAgent(ua = '') {
  const b = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${b} on ${os}` : b;
}

function Privacy() {
  const { user } = useAuth();
  const save = useSettingsSaver();
  const { toast, error } = useToast();
  const [word, setWord] = useState('');
  const [lists, setLists] = useState(null);
  const [requests, setRequests] = useState([]);
  const loadLists = () => api.get('/me/blocks').then(setLists).catch(() => setLists({ blocks: [], mutes: [] }));
  useEffect(() => { loadLists(); api.get('/me/follow-requests').then((d) => setRequests(d.items)).catch(() => {}); }, []);

  const addWord = (e) => {
    e.preventDefault();
    const w = word.trim().toLowerCase();
    if (!w || user.mutedWords.includes(w)) return;
    save({ mutedWords: [...user.mutedWords, w] }, `Muted “${w}”`).then((ok) => ok && setWord(''));
  };
  const undo = async (entry) => {
    try {
      if (entry.anon) await api.del(`/me/blocks/anon/${encodeURIComponent(entry.handle)}`);
      else await api.del(`/users/${entry.user.username}/${entry.kind}`);
      toast(entry.kind === 'block' ? 'Unblocked' : 'Unmuted'); loadLists();
    } catch (e) { error(e); }
  };
  const answer = async (u, accept) => {
    try { await api.post(`/me/follow-requests/${u.id}`, { accept }); setRequests((r) => r.filter((x) => x.id !== u.id)); toast(accept ? `@${u.username} can now see your posts` : 'Request declined'); } catch (e) { error(e); }
  };

  const List = ({ items, empty }) => (!items?.length ? <p className="small muted mt-8">{empty}</p> : items.map((x, i) => (
    <div key={i} className="row gap-12" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
      {x.anon ? <><span className="avatar anon" style={{ width: 36, height: 36, background: 'var(--surface-3)' }}><span>👻</span></span><span className="grow small"><b>{x.label || 'Anonymous poster'}</b><br /><span className="tiny muted">Hidden on anonymous posts only</span></span></>
        : <><Avatar user={x.user} size={36} /><span className="grow small"><b><UserName user={x.user} /></b><br /><span className="tiny muted">@{x.user.username}</span></span></>}
      <button className="btn btn-soft btn-sm" onClick={() => undo(x)}>{x.kind === 'block' ? 'Unblock' : 'Unmute'}</button>
    </div>
  )));

  return (
    <div className="stack gap-20">
      <section className="card pad">
        <h2 className="h-section">Who can see you</h2>
        <Row title="Private account" hint="Only approved followers see your posts and bio. Anonymous posts are always anonymous either way."><Switch label="Private account" checked={user.isPrivate} onChange={(v) => save({ isPrivate: v }, v ? 'Your account is now private' : 'Your account is now public')} /></Row>
        <Row title="Show me in search & suggestions" hint="When off, people can only find you through a direct link or your public posts."><Switch label="Discoverable" checked={user.discoverable} onChange={(v) => save({ discoverable: v })} /></Row>
        <Row title="Hide follower counts" hint="Other people won’t see how many followers you have or who they are."><Switch label="Hide counts" checked={user.hideCounts} onChange={(v) => save({ hideCounts: v })} /></Row>
        <Row title="Who can mention you" hint="Mentions from others create a notification.">
          <select className="select" value={user.allowMentions} onChange={(e) => save({ allowMentions: e.target.value })} aria-label="Who can mention you">
            <option value="everyone">Everyone</option><option value="following">People I follow</option><option value="none">No one</option>
          </select>
        </Row>
        <Row title="Who can message you" hint="People you don’t follow arrive as a request first.">
          <select className="select" value={user.allowDms} onChange={(e) => save({ allowDms: e.target.value })} aria-label="Who can message you">
            <option value="everyone">Everyone</option><option value="following">People I follow</option><option value="none">No one</option>
          </select>
        </Row>
        <div className="notice info mt-12"><Icon name="info" size={18} /><span>Adults can only chat with someone under 18 if the under-18 follows them. You can block or report anyone from inside a chat.</span></div>
      </section>

      {requests.length > 0 && (
        <section className="card pad">
          <h2 className="h-section">Follow requests <span className="count">{requests.length}</span></h2>
          {requests.map((u) => (
            <div key={u.id} className="row gap-12" style={{ padding: '10px 0' }}>
              <Avatar user={u} size={38} /><span className="grow small"><b><UserName user={u} /></b><br /><span className="tiny muted">@{u.username}</span></span>
              <button className="btn btn-primary btn-sm" onClick={() => answer(u, true)}>Accept</button>
              <button className="btn btn-soft btn-sm" onClick={() => answer(u, false)}>Decline</button>
            </div>
          ))}
        </section>
      )}

      <section className="card pad">
        <h2 className="h-section">Sensitive content</h2>
        <Row title="Blur sensitive posts" hint="Posts with content warnings (e.g. in Vent Space) are covered until you tap to view."><Switch label="Blur sensitive" checked={user.sensitiveBlur} onChange={(v) => save({ sensitiveBlur: v })} /></Row>
        <h3 className="mt-16" style={{ fontSize: 14.5 }}>Muted words</h3>
        <p className="small muted">Posts and comments containing these words are hidden from your feeds.</p>
        <form className="row gap-8 mt-8" onSubmit={addWord}><input className="input" maxLength={40} placeholder="Add a word or phrase" value={word} onChange={(e) => setWord(e.target.value)} /><button className="btn btn-dark" disabled={!word.trim()}>Mute</button></form>
        <div className="row wrap gap-6 mt-12">{user.mutedWords.map((w) => <button key={w} className="chip sm" onClick={() => save({ mutedWords: user.mutedWords.filter((x) => x !== w) }, `Unmuted “${w}”`)}>{w} <Icon name="x" size={13} /></button>)}</div>
      </section>

      <section className="card pad">
        <h2 className="h-section">Blocked</h2>
        <p className="small muted">Blocked people can’t see your profile or posts, follow, mention or interact with you. They aren’t told.</p>
        {!lists ? <PageLoading /> : <List items={lists.blocks} empty="You haven’t blocked anyone." />}
        <h2 className="h-section mt-20">Muted</h2>
        <p className="small muted">You won’t see their posts. They can still see yours.</p>
        {!lists ? <PageLoading /> : <List items={lists.mutes} empty="You haven’t muted anyone." />}
      </section>
    </div>
  );
}

function Notifications() {
  const { user } = useAuth();
  const save = useSettingsSaver();
  const prefs = user.notifPrefs || {};
  return (
    <section className="card pad">
      <h2 className="h-section">Notify me about</h2>
      {NOTIF_PREFS.map(([k, label]) => (
        <Row key={k} title={label}><Switch label={label} checked={prefs[k] !== false} onChange={(v) => save({ notifPrefs: { [k]: v } })} /></Row>
      ))}
      <p className="small muted mt-12">Safety and account notices from the TIMU team are always delivered to your Inbox.</p>
    </section>
  );
}

function Appearance() {
  const { pref, setPref } = useTheme();
  const { user } = useAuth();
  const save = useSettingsSaver();
  return (
    <div className="stack gap-20">
    <section className="card pad">
      <h2 className="h-section">🔥 Streaks</h2>
      <Row title="Show my streak" hint="Counts the days in a row you open TIMU. It’s private, and one missed day a week is covered by a freeze."><Switch label="Show my streak" checked={user.streakEnabled !== false} onChange={(v) => save({ streakEnabled: v }, v ? 'Streaks on 🔥' : 'Streaks off')} /></Row>
    </section>
    <section className="card pad">
      <h2 className="h-section">Theme</h2>
      <div className="row gap-8 mt-12 wrap">
        {[['light', 'Light', 'sun'], ['dark', 'Dark', 'moon'], ['system', 'Match device', 'settings']].map(([k, l, ic]) => (
          <button key={k} className={`chip ${pref === k ? 'active' : ''}`} onClick={() => setPref(k)}><Icon name={ic} size={16} /> {l}</button>
        ))}
      </div>
    </section>
    </div>
  );
}

const ACTION_LABEL = { remove: 'Content removed', warn: 'Warning', suspend: 'Suspension', ban: 'Ban', community_ban: 'Banned from a community' };

function Standing() {
  const { user } = useAuth();
  const { toast, error } = useToast();
  const [d, setD] = useState(null);
  const [appealing, setAppealing] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api.get('/appeals/standing').then(setD).catch(error);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);
  const submit = async () => {
    setBusy(true);
    try { await api.post('/appeals', { actionId: appealing.id, message: msg }); toast('Appeal sent — a moderator will review it'); setAppealing(null); setMsg(''); load(); } catch (e) { error(e); } finally { setBusy(false); }
  };
  if (!d) return <PageLoading />;
  const good = d.status === 'active' && !d.actions.length;
  return (
    <div className="stack gap-20">
      <section className={`card pad ${good ? '' : ''}`}>
        <div className="row gap-12">
          <span style={{ fontSize: 34 }}>{d.status === 'suspended' ? '⏸️' : good ? '💚' : '🟡'}</span>
          <div>
            <h2 className="h-section">{d.status === 'suspended' ? 'Your account is suspended' : good ? 'Your account is in good standing' : 'Your account is active'}</h2>
            <p className="small muted">{d.status === 'suspended' ? `You can read TIMU but can’t post, comment, react or chat until ${fullDate(d.suspendedUntil)}.` : good ? 'No moderation decisions on your account. Thanks for keeping TIMU kind.' : `${d.strikes} strike${d.strikes === 1 ? '' : 's'} on record. Strikes are reduced if an appeal succeeds.`}</p>
          </div>
        </div>
      </section>
      <section className="card pad">
        <h2 className="h-section">Decisions about your account</h2>
        {!d.actions.length ? <Empty emoji="✨" title="Nothing here">You have no moderation history.</Empty> : d.actions.map((a) => (
          <div key={a.id} className="stack gap-6" style={{ padding: '14px 0', borderBottom: '1px solid var(--line)' }}>
            <div className="row between gap-8"><b>{ACTION_LABEL[a.action] || a.action}</b><span className="tiny muted">{fullDate(a.createdAt)}</span></div>
            <div className="small">Reason: {a.reason}</div>
            {a.excerpt && <div className="small muted" style={{ borderLeft: '3px solid var(--line)', paddingLeft: 10 }}>“{a.excerpt}”</div>}
            {a.appeal ? (
              <div className="row gap-8 small"><span className={`status-pill ${a.appeal.status === 'overturned' ? 'ok' : a.appeal.status === 'pending' ? 'pending' : 'neutral'}`}>Appeal {a.appeal.status}</span>{a.appeal.response && <span className="muted">{a.appeal.response}</span>}</div>
            ) : a.appealable ? <div><button className="btn btn-soft btn-sm" onClick={() => setAppealing(a)}>Appeal this decision</button></div> : <span className="tiny muted">No appeal available</span>}
          </div>
        ))}
        <p className="small muted mt-12">Questions? <Link to="/support" className="link">Contact support</Link> · Read the <Link to="/guidelines" className="link">Community Guidelines</Link>.</p>
      </section>
      <Modal open={!!appealing} onClose={() => setAppealing(null)} title="Appeal decision" footer={<><button className="btn btn-soft" onClick={() => setAppealing(null)}>Cancel</button><button className="btn btn-primary" disabled={msg.trim().length < 10 || busy} onClick={submit}>{busy ? 'Sending…' : 'Send appeal'}</button></>}>
        <p className="small muted">Tell us why you think this decision was a mistake. A different moderator will review it. You can appeal each decision once.</p>
        <textarea className="textarea mt-12" rows={5} maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="At least 10 characters" />
      </Modal>
      {user.status === 'suspended' && null}
    </div>
  );
}

export default function Settings() {
  const { pathname } = useLocation();
  const section = pathname.replace(/\/$/, '');
  const Body = { '/settings/privacy': Privacy, '/settings/notifications': Notifications, '/settings/appearance': Appearance, '/settings/standing': Standing }[section] || Account;
  return (
    <main className="main-col wide">
      <h1 className="h-page pad-x mb-16">Settings</h1>
      <div className="settings-grid">
        <nav className="settings-nav pad-x" aria-label="Settings sections">
          {SECTIONS.map(([to, label, icon]) => <NavLink key={to} to={to} end className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon name={icon} size={18} /><span>{label}</span></NavLink>)}
          <NavLink to="/guidelines" className="nav-item"><Icon name="book" size={18} /><span>Guidelines</span></NavLink>
          <NavLink to="/support" className="nav-item"><Icon name="help" size={18} /><span>Help & support</span></NavLink>
        </nav>
        <div><Body /></div>
      </div>
    </main>
  );
}
