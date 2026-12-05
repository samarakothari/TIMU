import React, { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import Icon from './Icon';
import { Avatar, Menu, MenuItem, MenuSep } from './ui';
import { StreakButton, StreakCelebration } from './Streak';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { useTheme } from '../context/ThemeContext';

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
    ['/timus', 'ghost', 'TIMUs'],
    ['/advice', 'help', 'Advice Corner'],
    ['/explore', 'compass', 'Explore'],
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
      <div className="sidebar-create"><Link to="/create" className="btn btn-primary btn-lg btn-block"><Icon name="plus" size={20} /><span className="label">Post</span></Link></div>
      <StreakButton variant="nav" />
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
        {user ? (
          <>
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
      {tab('/timus', 'ghost', 'TIMUs')}
      <NavLink to="/create" aria-label="Post"><span className="create-fab"><Icon name="plus" size={24} stroke={2.4} /></span></NavLink>
      {tab('/advice', 'help', 'Advice')}
      {user ? (
        <NavLink to={`/u/${user.username}`} className={({ isActive }) => (isActive ? 'active' : '')} aria-label="Profile"><Avatar user={user} size={26} /><span>Profile</span></NavLink>
      ) : tab('/login', 'user', 'Profile')}
    </nav>
  );
}

export default function AppShell({ wide = false }) {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="shell">
      <Sidebar />
      <TopBar />
      <div className={`main ${wide ? 'wide' : ''}`}>
        <Outlet />
      </div>
      <BottomBar />
      <StreakCelebration />
    </div>
  );
}
