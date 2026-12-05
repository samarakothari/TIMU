import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icon';
import Feed from '../components/Feed';
import { Avatar, UserName, Tabs, Empty, PageLoading, Modal, Menu, MenuItem, MenuSep, useInfinite, useConfirm, Spinner } from '../components/ui';
import ReportDialog from '../components/ReportDialog';
import { api, qs } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { compact } from '../lib/format';

const EMOJIS = ['✨', '🌸', '🌙', '🔥', '🌈', '🎧', '🍓', '🦋', '⚡', '🌊', '🍀', '🎨', '🐸', '🎮', '📚', '🏀', '🧋', '🪐'];
const COLORS = ['#fb7185', '#f472b6', '#d946ef', '#a855f7', '#6366f1', '#3b82f6', '#0ea5e9', '#14b8a6', '#22c55e', '#f59e0b', '#f97316', '#ef4444'];

function EditProfile({ open, onClose, onSaved }) {
  const { user, setUser } = useAuth();
  const { error, toast } = useToast();
  const [f, setF] = useState({});
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  useEffect(() => { if (open && user) setF({ displayName: user.displayName, username: user.username, bio: user.bio, pronouns: user.pronouns, avatarEmoji: user.avatarEmoji, avatarColor: user.avatarColor, avatarUrl: user.avatarUrl }); }, [open, user]);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    try { const r = await api.upload(file, 'avatar'); set('avatarUrl', r.url); } catch (e) { error(e); } finally { setUploading(false); }
  };
  const save = async () => {
    setBusy(true);
    try {
      const r = await api.patch('/me/profile', f);
      setUser(r.user); toast('Profile updated'); onSaved(r.user); onClose();
    } catch (e) { error(e); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Edit profile" size="lg" footer={<><button className="btn btn-soft" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={busy || uploading}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <div className="stack gap-16">
        <div className="row gap-16">
          <div style={{ position: 'relative' }}><Avatar user={{ ...user, ...f }} size={84} ring />{uploading && <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}><Spinner /></span>}</div>
          <div className="stack gap-8">
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files[0])} />
            <button className="btn btn-soft btn-sm" onClick={() => fileRef.current?.click()}><Icon name="image" size={16} /> Upload photo</button>
            {f.avatarUrl && <button className="btn btn-ghost btn-sm" onClick={() => set('avatarUrl', null)}>Use emoji instead</button>}
          </div>
        </div>
        {!f.avatarUrl && (
          <>
            <div className="row wrap gap-6">{EMOJIS.map((e) => <button key={e} className={`chip ${f.avatarEmoji === e ? 'active' : ''}`} style={{ fontSize: 18 }} onClick={() => set('avatarEmoji', e)}>{e}</button>)}</div>
            <div className="row wrap gap-8">{COLORS.map((c) => <button key={c} aria-label={c} onClick={() => set('avatarColor', c)} style={{ width: 30, height: 30, borderRadius: '50%', background: c, boxShadow: f.avatarColor === c ? `0 0 0 3px var(--bg), 0 0 0 5px ${c}` : 'none' }} />)}</div>
          </>
        )}
        <div className="grid-2">
          <div className="field"><label htmlFor="ed-dn">Display name</label><input id="ed-dn" className="input" maxLength={40} value={f.displayName || ''} onChange={(e) => set('displayName', e.target.value)} /></div>
          <div className="field"><label htmlFor="ed-un">Username</label><input id="ed-un" className="input" maxLength={20} value={f.username || ''} onChange={(e) => set('username', e.target.value.toLowerCase())} /></div>
        </div>
        <div className="field"><label htmlFor="ed-pr">Pronouns</label><input id="ed-pr" className="input" maxLength={30} value={f.pronouns || ''} onChange={(e) => set('pronouns', e.target.value)} placeholder="optional" /></div>
        <div className="field"><label htmlFor="ed-bio">Bio</label><textarea id="ed-bio" className="textarea" rows={3} maxLength={200} value={f.bio || ''} onChange={(e) => set('bio', e.target.value)} /><span className="hint">No phone numbers, addresses, school names or social handles — keep yourself safe.</span></div>
      </div>
    </Modal>
  );
}

function PeopleList({ username, which, onClose }) {
  const [items, setItems] = useState(null);
  useEffect(() => { if (which) api.get(`/users/${username}/${which}`).then((d) => setItems(d.items)).catch(() => setItems([])); }, [username, which]);
  return (
    <Modal open={!!which} onClose={onClose} title={which === 'followers' ? 'Followers' : 'Following'}>
      {!items ? <PageLoading /> : !items.length ? <p className="muted">Nobody here yet.</p> : items.map((u) => (
        <Link key={u.id} to={`/u/${u.username}`} className="person-row" onClick={onClose}><Avatar user={u} size={40} /><span className="grow"><b><UserName user={u} link={false} /></b><span className="tiny muted"> @{u.username}</span></span></Link>
      ))}
    </Modal>
  );
}

export default function Profile() {
  const { username } = useParams();
  const { user } = useAuth();
  const { toast, error } = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [p, setP] = useState(null);
  const [err, setErr] = useState(null);
  const [tab, setTab] = useState('posts');
  const [editing, setEditing] = useState(false);
  const [list, setList] = useState(null);
  const [reporting, setReporting] = useState(false);
  const load = () => api.get(`/users/${username}`).then((d) => setP(d.profile)).catch(setErr);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setP(null); setErr(null); setTab('posts'); load(); }, [username]);
  const isSelf = p?.isSelf;
  const feed = useInfinite((cursor) => {
    if (tab === 'mine') return api.get(`/me/posts${qs({ cursor })}`);
    if (tab === 'saved') return api.get(`/me/bookmarks${qs({ cursor })}`);
    return api.get(`/users/${username}/posts${qs({ cursor, tab })}`);
  }, [username, tab]);

  const relAction = async (path, method = 'post', msg) => {
    try { const r = await api[method](`/users/${username}/${path}`); if (r.relation) setP((x) => ({ ...x, relation: r.relation })); if (msg) toast(msg); load(); } catch (e) { error(e); }
  };
  const follow = () => (!user ? navigate('/login') : p.relation.following || p.relation.requested ? relAction('follow', 'del') : relAction('follow', 'post', p.isPrivate ? 'Follow request sent' : undefined));
  const block = async () => {
    if (p.relation.blocked) return relAction('block', 'del', 'Unblocked');
    if (await confirm({ title: `Block @${p.username}?`, body: 'They won’t be able to see your profile or posts, follow you, mention you or interact with you. They won’t be notified.', confirmLabel: 'Block', danger: true })) relAction('block', 'post', 'Blocked');
  };

  if (err) return <main className="main-col"><Empty emoji="🫥" title="This account doesn’t exist" action={<Link to="/" className="btn btn-primary">Go home</Link>}>It may have been deleted, or the link is wrong.</Empty></main>;
  if (!p) return <main className="main-col"><PageLoading /></main>;
  const tabs = [{ key: 'posts', label: 'Posts' }, { key: 'polls', label: 'Polls' }, { key: 'media', label: 'Media' }, ...(isSelf ? [{ key: 'mine', label: 'All mine' }, { key: 'saved', label: 'Saved' }] : [])];
  return (
    <main className="main-col">
      <section className="card profile-head flush-mobile">
        <div className="row between" style={{ alignItems: 'flex-end' }}>
          <Avatar user={p} size={92} ring />
          <div className="row gap-8">
            {isSelf ? (
              <>
                <button className="btn btn-outline btn-sm" onClick={() => setEditing(true)}>Edit profile</button>
                <Link to="/settings" className="icon-btn sm" aria-label="Settings"><Icon name="settings" size={18} /></Link>
              </>
            ) : (
              <>
                {!p.relation.blocked && <button className={`btn btn-sm ${p.relation.following || p.relation.requested ? 'btn-soft' : 'btn-dark'}`} onClick={follow}>
                  {p.relation.following ? <><Icon name="userCheck" size={16} /> Following</> : p.relation.requested ? 'Requested' : p.relation.followsYou ? 'Follow back' : <><Icon name="userPlus" size={16} /> Follow</>}
                </button>}
                {user && (
                  <Menu trigger={<button className="icon-btn sm" aria-label="More"><Icon name="more" size={18} /></button>}>
                    <MenuItem icon="link" onClick={() => { navigator.clipboard?.writeText(window.location.href); toast('Link copied'); }}>Copy profile link</MenuItem>
                    {p.relation.followsYou && <MenuItem icon="x" onClick={() => relAction('follower', 'del', 'Removed from your followers')}>Remove follower</MenuItem>}
                    <MenuSep />
                    <MenuItem icon="mute" onClick={() => relAction('mute', p.relation.muted ? 'del' : 'post', p.relation.muted ? 'Unmuted' : 'Muted — you won’t see their posts')}>{p.relation.muted ? 'Unmute' : 'Mute'}</MenuItem>
                    <MenuItem icon="block" danger onClick={block}>{p.relation.blocked ? 'Unblock' : 'Block'}</MenuItem>
                    <MenuItem icon="flag" danger onClick={() => setReporting(true)}>Report profile</MenuItem>
                  </Menu>
                )}
              </>
            )}
          </div>
        </div>
        <h1 className="h-page mt-12 row gap-8 wrap">{p.displayName}{p.isTeam && <span className="badge-team">TIMU Team</span>}{p.isDemo && <span className="badge-demo">Demo</span>}</h1>
        <div className="muted small row gap-6 wrap">@{p.username}{p.pronouns && <span>· {p.pronouns}</span>}{p.isPrivate && <span className="row gap-4">· <Icon name="lock" size={13} /> Private</span>}{p.relation.followsYou && <span className="status-pill neutral">Follows you</span>}</div>
        {p.bio && <p className="mt-12" style={{ whiteSpace: 'pre-wrap' }}>{p.bio}</p>}
        <div className="stats mt-16">
          <div><b>{compact(p.counts.posts)}</b><span>posts</span></div>
          {p.counts.followers != null ? (
            <>
              <button style={{ textAlign: 'left' }} onClick={() => !p.locked && setList('followers')}><b>{compact(p.counts.followers)}</b><span>followers</span></button>
              <button style={{ textAlign: 'left' }} onClick={() => !p.locked && setList('following')}><b>{compact(p.counts.following)}</b><span>following</span></button>
            </>
          ) : <div className="tiny muted" style={{ alignSelf: 'center' }}>Follower counts hidden</div>}
          <div><b>{p.badges.length}</b><span>badges</span></div>
        </div>
        {p.badges.length > 0 && (
          <div className="row gap-6 wrap mt-16">
            {p.badges.slice(0, 8).map((b) => <span key={b.key} className="chip sm" title={b.description}>{b.emoji} {b.name}</span>)}
            {isSelf && <Link to="/badges" className="chip sm">See all →</Link>}
          </div>
        )}
        {p.communities?.length > 0 && (
          <div className="row gap-6 wrap mt-12">{p.communities.slice(0, 6).map((c) => <Link key={c.slug} to={`/communities/${c.slug}`} className="chip sm">{c.emoji} {c.name}{c.role !== 'member' ? ' · mod' : ''}</Link>)}</div>
        )}
      </section>

      {p.relation.blocked ? <Empty emoji="🚫" title={`You blocked @${p.username}`} action={<button className="btn btn-soft" onClick={block}>Unblock</button>}>You won’t see their content.</Empty>
        : p.locked ? <Empty emoji="🔒" title="This account is private">{p.relation.requested ? 'Your follow request is pending.' : 'Follow to see their posts and profile.'}</Empty> : (
          <>
            <div className="sticky-head pad-x mt-8"><Tabs tabs={tabs} value={tab} onChange={setTab} layoutId="proftab" /></div>
            <div className="pad-x mt-12">
              {tab === 'mine' && <div className="notice info mb-12"><Icon name="ghost" size={18} /><span>Only you can see this tab. It includes your anonymous posts and anything under review.</span></div>}
              <Feed feed={feed} empty={<Empty emoji={tab === 'saved' ? '🔖' : '✍️'} title={tab === 'saved' ? 'No saved posts' : isSelf ? 'You haven’t posted publicly yet' : 'No posts yet'}>{isSelf && tab === 'posts' ? 'Anonymous posts never appear on your profile.' : null}</Empty>} />
            </div>
          </>
        )}
      {isSelf && <EditProfile open={editing} onClose={() => setEditing(false)} onSaved={(u) => { if (u.username !== username) navigate(`/u/${u.username}`, { replace: true }); else load(); }} />}
      <PeopleList username={username} which={list} onClose={() => setList(null)} />
      <ReportDialog open={reporting} onClose={() => setReporting(false)} targetType="user" targetId={p.id} label="profile" />
    </main>
  );
}
