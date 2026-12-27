import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import Icon from '../components/Icon';
import TodayCard from '../components/TodayCard';
import { useAuth } from '../context/AuthContext';
import { invitedBy } from '../lib/site';

const TILES = [
  { to: '/create', emoji: '✍️', title: 'Post', sub: 'Share your TIMU', tone: 'primary' },
  { to: '/timus', emoji: '🤦', title: 'Browse TIMUs', sub: 'One mess-up at a time' },
  { to: '/explore', emoji: '🔍', title: 'Explore', sub: 'Every category' },
  { to: '/chats', emoji: '💬', title: 'Chats', sub: 'Send one to a friend' },
  { to: '/leaderboard', emoji: '🏆', title: 'Leaderboard', sub: 'Hall of Chaos' },
  { to: '/advice', emoji: '🧭', title: 'Advice Corner', sub: 'Funny, but useful', tone: 'advice' },
];

/**
 * Home: the TIMU wordmark, six big doors into the app and the TIMU of the day. Visitors see it full
 * screen with Log in / Sign up; members see it inside the app.
 */
export default function Home({ standalone = false }) {
  const { user } = useAuth();
  const inviter = invitedBy();
  return (
    <main className={`hub ${standalone ? 'standalone' : 'main-col'}`}>
      <motion.div className="hub-inner" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}>
        <h1 className="hub-word"><span className="grad-text">TIMU</span></h1>
        <p className="hub-sub">{user ? `Hey ${user.displayName.split(' ')[0]}, what did you mess up today?` : 'Today I Messed Up'}</p>
        {!user && inviter && <p className="hub-invite">👋 <b>@{inviter}</b> thinks you’ve messed up enough to join</p>}
        <nav className="hub-grid" aria-label="Go to">
          {TILES.map((t, i) => (
            <motion.div key={t.to} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + i * 0.04 }}>
              <Link to={t.to} className={`hub-tile ${t.tone || ''}`}>
                <span className="em" aria-hidden="true">{t.emoji}</span>
                <b>{t.title}</b>
                <span>{t.sub}</span>
              </Link>
            </motion.div>
          ))}
        </nav>
        <TodayCard />
        {user && (
          <Link to="/invite" className="hub-more"><span aria-hidden="true">🫂</span><span className="grow"><b>Invite a friend</b><small>You know exactly who needs this app</small></span><Icon name="right" size={18} /></Link>
        )}
        {!user && <p className="hub-links"><Link to="/login">Log in</Link><span>·</span><Link to="/signup">Sign up</Link></p>}
      </motion.div>
    </main>
  );
}
