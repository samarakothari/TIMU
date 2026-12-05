import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import Icon from './Icon';
import { Avatar, Menu, MenuItem, MenuSep } from './ui';
import SearchBox from './SearchBox';
import { StreakButton, StreakCelebration } from './Streak';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { useTheme } from '../context/ThemeContext';
import { api } from '../api/client';
import { compact, plural } from '../lib/format';

const Count = ({ n }) => (n > 0 ? <span className="count">{n > 99 ? '99+' : n}</span> : null);

export function Wordmark({ short }) {
  return <span className="wordmark"><span className="grad-text">timu</span>{!short && <span className="dot" />}</span>;
}

function Sidebar() {
  const { user, logout } = useAuth();
  const { unread, inboxUnread } = useRealtime();
  const { theme, toggle } = useTheme();
  const items = [
    ['/', 'home', 'Home'],
    ['/explore', 'compass', 'Explore'],
    ['/c/today-i-messed-up', 'ghost', 'TIMUs'],
    ['/communities', 'users', 'Communities'],
    ['/leaderboard', 'trophy', 'Leaderboard'],
    ['/notifications', 'bell', 'Notifications', unread],
    ['/inbox', 'inbox', 'Inbox', inboxUnread],
    [user ? `/u/${user.username}` : '/login', 'user', 'Profile'],
  ];
  return (
    <aside className="sidebar" aria-label="Main navigation">
      <Link to="/" aria-label="TIMU home"><span className="wordmark"><span className="grad-text">timu</span><span className="dot full" /></span></Link>
      {items.map(([to, icon, label, n]) => (
        <NavLink key={label} to={to} end={to === '/'} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <Icon name={icon} size={23} /><span className="label">{label}</span>{n > 0 && <span className="count">{n > 99 ? '99+' : n}</span>}
        </NavLink>
      ))}
      <StreakButton variant="nav" />
      <div className="sidebar-create"><Link to="/create" className="btn btn-primary btn-lg btn-block"><Icon name="plus" size={20} /><span className="label">Create</span></Link></div>
      <div className="sidebar-foot">
        {user ? (
          <Menu align="left" width={240} trigger={
            <button className="nav-item" style={{ width: '100%' }} aria-label="Account menu">
              <Avatar user={user} size={30} /><span className="label truncate" style={{ textAlign: 'left' }}>{user.displayName}<br /><span className="tiny muted">@{user.username}</span></span>
            </button>}>
            <MenuItem icon="user" to={`/u/${user.username}`}>Your profile</MenuItem>
            <MenuItem icon="bookmark" to="/saved">Saved posts</MenuItem>
            <MenuItem icon="file" to="/drafts">Drafts</MenuItem>
            <MenuItem icon="award" to="/badges">Badges</MenuItem>
            <MenuItem icon="settings" to="/settings">Settings & privacy</MenuItem>
            <MenuItem icon={theme === 'dark' ? 'sun' : 'moon'} onClick={toggle}>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</MenuItem>
            <MenuSep />
            <MenuItem icon="help" to="/support">Help & support</MenuItem>
            <MenuItem icon="logout" onClick={logout}>Log out</MenuItem>
          </Menu>
        ) : (
          <>
            <Link to="/login" className="btn btn-outline btn-block">Log in</Link>
            <button className="nav-item" onClick={toggle}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /><span className="label">Theme</span></button>
          </>
        )}
      </div>
    </aside>
  );
}

function TopBar() {
  const { unread, inboxUnread } = useRealtime();
  const { user } = useAuth();
  return (
    <header className="topbar">
      <Link to="/" aria-label="TIMU home"><Wordmark /></Link>
      <div className="row gap-4">
        <Link to="/search" className="icon-btn" aria-label="Search"><Icon name="search" /></Link>
        <Link to="/leaderboard" className="icon-btn" aria-label="Leaderboard"><Icon name="trophy" /></Link>
        {user ? (
          <>
            <StreakButton variant="chip" />
            <Link to="/notifications" className="icon-btn" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}><Icon name="bell" /><Count n={unread} /></Link>
            <Link to="/inbox" className="icon-btn" aria-label="Inbox"><Icon name="inbox" /><Count n={inboxUnread} /></Link>
          </>
        ) : <Link to="/login" className="btn btn-primary btn-sm">Log in</Link>}
      </div>
    </header>
  );
}

function BottomBar() {
  const { user } = useAuth();
  const tab = (to, icon, label, end) => (
    <NavLink to={to} end={end} className={({ isActive }) => (isActive ? 'active' : '')} aria-label={label}>
      <Icon name={icon} size={24} /><span>{label}</span>
    </NavLink>
  );
  return (
    <nav className="bottombar" aria-label="Main navigation">
      {tab('/', 'home', 'Home', true)}
      {tab('/explore', 'compass', 'Explore')}
      <NavLink to="/create" aria-label="Create post"><span className="create-fab"><Icon name="plus" size={24} stroke={2.4} /></span></NavLink>
      {tab('/communities', 'users', 'Communities')}
      {user ? (
        <NavLink to={`/u/${user.username}`} className={({ isActive }) => (isActive ? 'active' : '')} aria-label="Profile"><Avatar user={user} size={26} /><span>Profile</span></NavLink>
      ) : tab('/login', 'user', 'Profile')}
    </nav>
  );
}

function RightRail() {
  const [data, setData] = useState(null);
  const [top, setTop] = useState(null);
  const { pathname } = useLocation();
  useEffect(() => {
    api.get('/explore').then(setData).catch(() => {});
    api.get('/leaderboard').then((d) => setTop(d.items.slice(0, 3))).catch(() => {});
  }, []);
  if (pathname.startsWith('/explore') || pathname.startsWith('/search')) return null;
  return (
    <aside className="rail" aria-label="Discover">
      <SearchBox />
      {data?.prompt && (
        <section className="panel prompt-panel">
          <div className="eyebrow">Today’s prompt</div>
          <p className="prompt-text">{data.prompt.text}</p>
          <div className="row between">
            <Link to={`/create?prompt=${data.prompt.id}`} className="btn btn-primary btn-sm">Answer</Link>
            <Link to={`/prompts/${data.prompt.id}`} className="tiny bold muted">See answers →</Link>
          </div>
        </section>
      )}
      {top?.length > 0 && !pathname.startsWith('/leaderboard') && (
        <section className="panel">
          <h3>🏆 Hall of Chaos <Link to="/leaderboard" className="tiny muted">View all</Link></h3>
          <ol className="rail-lb">
            {top.map((p, i) => (
              <li key={p.id}><Link to={`/p/${p.id}`}>
                <span className="m">{['🥇', '🥈', '🥉'][i]}</span>
                <span className="grow truncate">{p.title || p.body}</span>
                <span className="tiny muted">{compact(p.reactions.total)}</span>
              </Link></li>
            ))}
          </ol>
        </section>
      )}
      {data?.topics?.length > 0 && (
        <section className="panel">
          <h3>Trending tags</h3>
          <div className="tag-cloud">
            {data.topics.slice(0, 8).map((t) => <Link key={t.tag} to={`/tags/${t.tag}`} className="chip sm">#{t.tag}</Link>)}
          </div>
        </section>
      )}
      {data?.communities?.length > 0 && (
        <section className="panel">
          <h3>Communities for you <Link to="/communities" className="tiny muted">See all</Link></h3>
          <div className="stack gap-10">
            {data.communities.slice(0, 4).map((c) => (
              <Link key={c.slug} to={`/communities/${c.slug}`} className="row gap-10 rail-comm">
                <span className="comm-icon" style={{ '--c': c.color, width: 36, height: 36, fontSize: 18, borderRadius: 10 }}>{c.emoji}</span>
                <span className="grow" style={{ minWidth: 0 }}><b className="small truncate" style={{ display: 'block' }}>{c.name}</b><span className="tiny muted">{plural(c.memberCount, 'member')}</span></span>
              </Link>
            ))}
          </div>
        </section>
      )}
      <div className="rail-foot tiny muted">
        <Link to="/guidelines">Guidelines</Link> · <Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link> · <Link to="/support">Support</Link> · <Link to="/highlights">Weekly highlights</Link>
        <div>© {new Date().getFullYear()} TIMU</div>
      </div>
    </aside>
  );
}

export default function AppShell({ rail = true }) {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="shell">
      <Sidebar />
      <TopBar />
      <div className="main">
        <Outlet />
        {rail && <RightRail />}
      </div>
      <BottomBar />
      <StreakCelebration />
    </div>
  );
}
