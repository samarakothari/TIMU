import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import Icon from './Icon';
import { useShare } from './ShareSheet';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { plural } from '../lib/format';

const VOTES = [['agree', '🔥', 'Agree'], ['disagree', '🧊', 'Nope']];
const people = (n) => plural(n, 'person', 'people');

/**
 * One hot take a day, the same for everybody. Four characters always vote
 * first; they are named, and real people are counted separately from them.
 */
export default function HotTake() {
  const { user } = useAuth();
  const { toast, error } = useToast();
  const navigate = useNavigate();
  const share = useShare();
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    api.get('/hot-take').then((x) => { if (live) setD(x); }).catch(() => {});
    return () => { live = false; };
  }, [user?.id]);
  if (!d?.text) return null;
  const { mine, regulars } = d;
  const agree = mine ? d.peopleAgree + regulars.filter((r) => r.vote === 'agree').length : 0;
  const pct = mine ? Math.round((agree / (d.people + regulars.length)) * 100) : 0;

  const vote = async (v) => {
    if (!user) { toast('Join to vote. It takes a minute.'); navigate('/signup'); return; }
    if (mine === v) return;
    setBusy(true);
    try { setD(await api.post('/hot-take/vote', { day: d.day, vote: v })); } catch (e) { error(e); } finally { setBusy(false); }
  };

  return (
    <motion.section className="take" aria-label="Hot take of the day" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
      <div className="take-top"><b>🌶️ Hot take of the day</b><span>New one tomorrow</span></div>
      <h2>{d.text}</h2>
      <div className="take-votes" role="group" aria-label="Do you agree?">
        {VOTES.map(([k, em, label]) => {
          const part = k === 'agree' ? pct : 100 - pct;
          return (
            <button key={k} type="button" disabled={busy} className={mine === k ? 'on' : ''} aria-pressed={mine === k} onClick={() => vote(k)}>
              {mine && <motion.i aria-hidden="true" initial={{ width: 0 }} animate={{ width: `${part}%` }} transition={{ duration: 0.5, ease: 'easeOut' }} />}
              <span>{em} {label}</span>{mine && <b>{part}%</b>}
            </button>
          );
        })}
      </div>
      {mine ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }}>
          <ul className="take-says">
            {regulars.map((r) => <li key={r.name}><span aria-hidden="true">{r.emoji}</span><div><b>{r.name}</b> <em>{r.vote === 'agree' ? 'agrees' : 'disagrees'}</em><p>{r.says}</p></div></li>)}
          </ul>
          <div className="take-foot">
            <span>{people(d.people)} and {regulars.length} characters voted</span>
            <Link to="/create?category=hot-takes" className="btn btn-ghost btn-sm">Argue</Link>
            <button type="button" className="btn btn-soft btn-sm" onClick={() => share({ take: d })}><Icon name="send" size={15} /> Send</button>
          </div>
        </motion.div>
      ) : (
        <p className="take-in">
          <span className="faces" aria-hidden="true">{regulars.map((r) => <i key={r.name}>{r.emoji}</i>)}</span>
          <span><b>{regulars[0].name}</b> and {regulars[1].name} have voted{d.people > 0 && <>, and so {d.people === 1 ? 'has' : 'have'} {people(d.people)}</>}. Vote to see what they said.</span>
        </p>
      )}
    </motion.section>
  );
}
