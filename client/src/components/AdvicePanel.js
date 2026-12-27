import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Icon from './Icon';
import ReportDialog from './ReportDialog';
import { CrisisCard } from './ui';
import { useShare } from './ShareSheet';
import { api } from '../api/client';
import { getSocket } from '../api/socket';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { COMMENT_REACTIONS } from '../lib/constants';
import { compact } from '../lib/format';

const WAITING = [
  'Waking the panel up',
  'Someone has brought a whiteboard',
  'Two of them are arguing about who goes first',
  'One of them is just here for the snacks',
  'Gathering evidence, and also biscuits',
  'The sensible one is asking everyone to sit down',
  'Checking nobody is about to suggest moving abroad',
];

function Waiting() {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % WAITING.length), 2600); return () => clearInterval(t); }, []);
  return (
    <div className="panel-wait" role="status">
      <div className="panel-faces" aria-hidden="true">{['🎭', '🕵️', '🧃', '🗂️', '🍵'].map((e, k) => <span key={e} style={{ animationDelay: `${k * 0.14}s` }}>{e}</span>)}</div>
      <AnimatePresence mode="wait">
        <motion.p key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>{WAITING[i]}…</motion.p>
      </AnimatePresence>
      <span className="tiny muted">Answers appear here by themselves, usually within a minute.</span>
    </div>
  );
}

/**
 * The panel of voices answering an advice question. `panel` comes from the API;
 * nothing is shown as an answer unless the server says the panel is ready.
 */
export default function AdvicePanel({ question, panel, onPanel }) {
  const { user } = useAuth();
  const { toast, error } = useToast();
  const navigate = useNavigate();
  const share = useShare();
  const [at, setAt] = useState(0);
  const [reporting, setReporting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pop, setPop] = useState(null);
  const tabs = useRef(null);
  const id = question.id;
  const status = panel?.status;
  const latest = useRef(onPanel);
  latest.current = onPanel;
  const refresh = useCallback(() => api.get(`/advice/${id}/panel`).then((d) => { if (d.panel) latest.current(d.panel); }).catch(() => {}), [id]);

  useEffect(() => {
    if (status !== 'pending') return undefined;
    const s = getSocket();
    const on = (d) => { if (d.postId === id) refresh(); };
    const watch = () => s.emit('post:watch', id);
    watch();
    s.on('connect', watch);
    s.on('advice:update', on);
    const poll = setInterval(refresh, 6000); // in case the live connection drops
    return () => { s.off('connect', watch); s.off('advice:update', on); s.emit('post:unwatch', id); clearInterval(poll); };
  }, [id, status, refresh]);

  if (!panel) return null;
  if (status === 'pending') return <section className="vpanel"><Waiting /></section>;
  if (status === 'care') return <section className="vpanel"><p className="mb-12">This one deserves real people, not a comedy panel. You matter, and there’s help right now.</p><CrisisCard /></section>;
  const retry = async () => {
    setBusy(true);
    try { const r = await api.post(`/advice/${id}/retry`); onPanel(r.panel || { ...panel, status: 'pending' }); } catch (e) { error(e); } finally { setBusy(false); }
  };
  if (status !== 'ready' || !panel.answers.length) {
    return (
      <section className="vpanel off">
        <span className="em" aria-hidden="true">{status === 'unavailable' ? '🪑' : '🫠'}</span>
        <div className="grow">
          <b>{status === 'unavailable' ? 'The panel’s chairs are empty' : 'The panel fell apart backstage'}</b>
          <p className="small muted">{status === 'unavailable' ? 'AI answers aren’t switched on right now. Real people can still answer below.' : 'We couldn’t write answers for this one, so there’s nothing to show. Real people can still answer below.'}</p>
        </div>
        {question.isMine && status !== 'unavailable' && <button className="btn btn-sm advice-btn" disabled={busy} onClick={retry}>{busy ? 'Trying…' : 'Try again'}</button>}
      </section>
    );
  }

  const list = panel.answers;
  const i = Math.min(at, list.length - 1);
  const a = list[i];
  const go = (n) => {
    const next = (n + list.length) % list.length;
    setAt(next);
    const strip = tabs.current;
    const el = strip?.children[next];
    if (el) strip.scrollTo({ left: el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  };
  const react = async (kind) => {
    if (!user) { toast('Log in to react'); navigate('/login'); return; }
    const next = a.reactions.mine === kind ? null : kind;
    if (next) setPop({ kind: next, id: Date.now() });
    try {
      const r = await api.post(`/advice/answers/${a.id}/react`, { kind: next });
      onPanel({ ...panel, answers: list.map((x) => (x.id === a.id ? { ...x, reactions: r.reactions } : x)) });
    } catch (e) { error(e); }
  };
  return (
    <section className="vpanel" aria-label="The panel’s answers">
      <div className="vpanel-head"><b>The panel has thoughts</b><span className="tiny muted">{i + 1} of {list.length}</span></div>
      <div className="voices" ref={tabs} role="tablist" aria-label="Voices">
        {list.map((x, k) => (
          <button key={x.id} role="tab" aria-selected={k === i} className={k === i ? 'on' : ''} onClick={() => go(k)} title={x.persona} aria-label={x.persona}>{x.emoji}</button>
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.article key={a.id} className={`voice v${i % 5}`} initial={{ opacity: 0, y: 14, rotate: i % 2 ? 1.2 : -1.2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2, ease: 'easeOut' }}>
          <span className="voice-who">{a.emoji} {a.persona}</span>
          <h3>{a.title}</h3>
          <p className="voice-open">{a.opener}</p>
          <p>{a.advice}</p>
          {a.closer && <p className="voice-close">{a.closer}</p>}
        </motion.article>
      </AnimatePresence>
      <div className="voice-actions">
        <div className="quick-reacts" role="group" aria-label="React to this answer">
          {COMMENT_REACTIONS.map((r) => (
            <button key={r.key} type="button" className={`qr ${a.reactions.mine === r.key ? 'on' : ''}`} onClick={() => react(r.key)} aria-pressed={a.reactions.mine === r.key} aria-label={`${r.label} (${a.reactions.counts[r.key] || 0})`} title={r.label}>
              <span className={`em ${pop?.kind === r.key ? 'pop' : ''}`} key={pop?.kind === r.key ? pop.id : 0}>{r.emoji}</span>
              {a.reactions.counts[r.key] > 0 && <span className="n">{compact(a.reactions.counts[r.key])}</span>}
            </button>
          ))}
        </div>
        <span className="grow" />
        <button className="act" onClick={() => share({ answer: { ...a, question } })} aria-label="Send this answer to a friend"><Icon name="send" size={18} /></button>
        {user && <button className="act" onClick={() => setReporting(a.id)} aria-label="Report this answer"><Icon name="flag" size={16} /></button>}
      </div>
      <div className="vpanel-foot">
        <span className="tiny muted">{panel.source === 'editorial' ? 'An example panel, written with AI by TIMU' : 'Written by AI for this question. Funny, not a professional.'}</span>
        <button className="btn btn-sm advice-btn" onClick={() => go(i + 1)}>{i === list.length - 1 ? 'Hear them again' : 'Next voice'} <Icon name="right" size={15} /></button>
      </div>
      <ReportDialog open={!!reporting} onClose={() => setReporting(null)} targetType="advice_answer" targetId={reporting} label="answer" />
    </section>
  );
}
