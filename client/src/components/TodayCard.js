import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import Icon from './Icon';
import { useShare } from './ShareSheet';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const VOTES = [['been', '🙋', 'Been there'], ['never', '😇', 'Could never']];

/** One story a day, the same one for everybody. Vote, see how many people are just as bad, done. */
export default function TodayCard() {
  const { user } = useAuth();
  const { toast, error } = useToast();
  const navigate = useNavigate();
  const share = useShare();
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    api.get('/today').then((x) => { if (live) setD(x); }).catch(() => {});
    return () => { live = false; };
  }, [user?.id]);
  if (!d?.post) return null;
  const { post, votes } = d;
  const pct = votes.mine ? Math.round((votes.been / votes.total) * 100) : null;

  const vote = async (v) => {
    if (!user) { toast('Join to vote. It takes a minute.'); navigate('/signup'); return; }
    if (votes.mine === v) return;
    setBusy(true);
    try { const r = await api.post('/today/vote', { postId: post.id, vote: v }); setD((x) => ({ ...x, votes: r.votes })); } catch (e) { error(e); } finally { setBusy(false); }
  };
  const verdict = votes.total === 1 ? 'You’re the first to vote. Send it to a friend and compare.'
    : votes.mine === 'been' ? (pct >= 50 ? `${pct}% of voters have been there too. You’re all a mess.` : `Only ${pct}% of voters admit it. Respect.`)
      : (pct >= 50 ? `${pct}% of voters have been there. Sure you haven’t?` : `${100 - pct}% of voters agree. Nobody would do this. Except one person.`);

  return (
    <motion.section className="today" aria-label="TIMU of the day" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
      <div className="today-top"><b>☀️ TIMU of the day</b><span>New one tomorrow</span></div>
      <Link to={`/p/${post.id}`} className="today-story">
        {post.title && <b>{post.title}</b>}
        <span>{post.body}</span>
      </Link>
      <div className="today-votes" role="group" aria-label="Have you done this?">
        {VOTES.map(([k, em, label]) => {
          const share100 = votes.mine ? (k === 'been' ? pct : 100 - pct) : 0;
          return (
            <button key={k} type="button" disabled={busy} className={votes.mine === k ? 'on' : ''} aria-pressed={votes.mine === k} onClick={() => vote(k)}>
              {votes.mine && <motion.i aria-hidden="true" initial={{ width: 0 }} animate={{ width: `${share100}%` }} transition={{ duration: 0.5, ease: 'easeOut' }} />}
              <span>{em} {label}</span>{votes.mine && <b>{share100}%</b>}
            </button>
          );
        })}
      </div>
      {votes.mine && (
        <div className="today-foot" role="status">
          <span>{verdict}</span>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => share({ post })}><Icon name="send" size={15} /> Send</button>
        </div>
      )}
    </motion.section>
  );
}
