import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon';
import SwipeDeck from '../components/SwipeDeck';
import { QuickReactions } from '../components/PostCard';
import AdvicePanel from '../components/AdvicePanel';
import { useShare } from '../components/ShareSheet';
import ReportDialog from '../components/ReportDialog';
import { Avatar, Empty, Menu, MenuItem, MenuSep, RichText, CrisisCard, Modal, useConfirm, useInfinite } from '../components/ui';
import { api, qs } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { compact } from '../lib/format';

export const ADVICE_TOPICS = [
  { key: 'friendships', label: 'Friendships', emoji: '🤝' },
  { key: 'school-pressure', label: 'School pressure', emoji: '📚' },
  { key: 'confidence', label: 'Confidence', emoji: '💪' },
  { key: 'studies', label: 'Studies', emoji: '✏️' },
  { key: 'social', label: 'Social situations', emoji: '🗣️' },
  { key: 'everyday', label: 'Everyday problems', emoji: '🌤️' },
];
const TOPIC_MAP = Object.fromEntries(ADVICE_TOPICS.map((t) => [t.key, t]));

/** Advice Corner: anonymous questions, a panel of AI voices and real people's answers, one question at a time. */
export default function Advice() {
  const [params, setParams] = useSearchParams();
  const topic = TOPIC_MAP[params.get('topic')] ? params.get('topic') : '';
  const sort = params.get('sort') === 'new' ? 'new' : 'helpful';
  const feed = useInfinite((cursor) => api.get(`/advice${qs({ topic: topic || undefined, sort, cursor, limit: 10 })}`), [topic, sort]);
  const set = (k, v) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };

  return (
    <main className="main-col deck-page advice-page">
      <div className="pad-x">
        <header className="advice-hero">
          <span className="advice-mark" aria-hidden="true">🧭</span>
          <div className="grow" style={{ minWidth: 0 }}>
            <h1>Advice Corner</h1>
            <p>Small problems, treated as emergencies. Useful by accident.</p>
          </div>
          <Link to="/advice/ask" className="btn advice-btn"><Icon name="plus" size={16} /> Ask</Link>
        </header>
        <nav className="topic-strip" aria-label="Topics">
          <button className={`topic-chip ${!topic ? 'on' : ''}`} onClick={() => set('topic', '')}>All topics</button>
          {ADVICE_TOPICS.map((t) => (
            <button key={t.key} className={`topic-chip ${topic === t.key ? 'on' : ''}`} onClick={() => set('topic', t.key)} aria-pressed={topic === t.key}>{t.emoji} {t.label}</button>
          ))}
        </nav>
        <div className="deck-toolbar">
          <div className="seg" role="tablist" aria-label="Sort questions">
            <button role="tab" aria-selected={sort === 'helpful'} className={sort === 'helpful' ? 'on' : ''} onClick={() => set('sort', '')}>💡 Popular</button>
            <button role="tab" aria-selected={sort === 'new'} className={sort === 'new' ? 'on' : ''} onClick={() => set('sort', 'new')}>✨ New</button>
          </div>
        </div>
        <SwipeDeck key={`${topic}:${sort}`} noun="question" feed={feed}
          empty={<Empty emoji="🧭" title="No questions here yet" action={<Link to="/advice/ask" className="btn advice-btn">Ask the first one</Link>}>The panel is bored and one of them has started juggling.</Empty>}
          renderItem={(q, { onChange, onRemove }) => <AdviceCard q={q} onChange={onChange} onRemove={onRemove} />} />
      </div>
    </main>
  );
}

function AdviceCard({ q, onChange, onRemove }) {
  const { user } = useAuth();
  const { toast, error } = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [reporting, setReporting] = useState(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [support, setSupport] = useState(null);
  const share = useShare();
  const topic = q.tags?.map((t) => TOPIC_MAP[t]).find(Boolean);
  const answers = q.answers || [];
  const login = () => { toast('Log in to join in'); navigate('/login'); };

  const react = async (kind) => {
    if (!user) return login();
    try { const r = await api.post(`/posts/${q.id}/react`, { kind }); onChange({ ...q, reactions: r.reactions }); } catch (e) { error(e); }
  };
  const helpful = async (a) => {
    if (!user) return login();
    const kind = a.reactions.mine === 'helpful' ? null : 'helpful';
    try {
      const r = await api.post(`/comments/${a.id}/react`, { kind });
      onChange({ ...q, answers: answers.map((x) => (x.id === a.id ? { ...x, reactions: r.reactions } : x)) });
    } catch (e) { error(e); }
  };
  const answer = async (e) => {
    e.preventDefault();
    if (!user) return login();
    if (!draft.trim()) return;
    setSending(true);
    try {
      const r = await api.post(`/posts/${q.id}/comments`, { body: draft.trim(), anon: true });
      setDraft('');
      if (r.support) setSupport(r.support);
      if (r.moderation?.held) toast(r.moderation.message || 'Your answer is being reviewed before it appears.');
      else toast('Answer posted anonymously');
      onChange({ ...q, commentsCount: q.commentsCount + 1, answers: [...answers, r.comment] });
    } catch (err) { error(err); } finally { setSending(false); }
  };
  const authorAction = async (action) => {
    const ok = await confirm({
      title: action === 'block' ? 'Block this anonymous poster?' : 'Hide questions from this poster?',
      body: action === 'block' ? 'You won’t see their posts or answers, and they can’t interact with yours. Their identity stays private, even from you.' : 'Their questions won’t show up for you. They won’t know.',
      confirmLabel: action === 'block' ? 'Block' : 'Hide', danger: action === 'block',
    });
    if (!ok) return;
    try { await api.post(`/posts/${q.id}/author-action`, { action }); toast(action === 'block' ? 'Blocked.' : 'Hidden.'); onRemove(q); } catch (e) { error(e); }
  };
  const del = async () => {
    if (!(await confirm({ title: 'Delete your question?', body: 'It and its answers will be removed for everyone.', confirmLabel: 'Delete', danger: true }))) return;
    try { await api.del(`/posts/${q.id}`); toast('Question deleted'); onRemove(q); } catch (e) { error(e); }
  };

  return (
    <article className="card advice-card" aria-label={q.title || 'Question'}>
      <header className="advice-q-head">
        <span className="advice-label">Question</span>
        {topic && <span className="advice-topic">{topic.emoji} {topic.label}</span>}
        <span className="grow" />
        <Menu trigger={<button className="icon-btn sm" aria-label="More options"><Icon name="more" size={20} /></button>}>
          <MenuItem icon="link" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/p/${q.id}`); toast('Link copied'); }}>Copy link</MenuItem>
          {q.isMine && <MenuItem icon="trash" danger onClick={del}>Delete question</MenuItem>}
          {!q.isMine && user && <><MenuSep /><MenuItem icon="eyeOff" onClick={() => authorAction('mute')}>Hide this poster</MenuItem><MenuItem icon="block" onClick={() => authorAction('block')}>Block this poster</MenuItem><MenuItem icon="flag" danger onClick={() => setReporting({ type: 'post', id: q.id })}>Report question</MenuItem></>}
          {!user && <MenuItem icon="flag" to="/login">Log in to report</MenuItem>}
        </Menu>
      </header>
      <h2 className="advice-q">{q.title || q.body}</h2>
      {q.title && q.body && <RichText text={q.body} className="advice-q-body" />}
      <div className="advice-asker"><Avatar user={q.author} size={22} /><span>{q.author?.displayName}</span></div>
      <div className="row gap-4 wrap"><QuickReactions reactions={q.reactions} onReact={react} disabled={q.status !== 'published'} /><span className="grow" />{q.status === 'published' && <button className="act send" onClick={() => share({ post: q })} aria-label="Send this question to a friend"><Icon name="send" size={18} /> Send</button>}</div>

      <AdvicePanel key={q.id} question={q} panel={q.panel} onPanel={(panel) => onChange({ ...q, panel })} />

      <section className="advice-answers" aria-label="Answers">
        <div className="advice-answers-head">
          <b>{answers.length ? 'More answers' : 'No other answers yet. Be the first.'}</b>
          {q.commentsCount > answers.length && <Link to={`/p/${q.id}#comments`} className="small bold">All {q.commentsCount} answers →</Link>}
        </div>
        {answers.map((a) => (
          <div key={a.id} className="advice-answer">
            <div className="advice-answer-who"><Avatar user={a.author} size={20} /><span>{a.author?.displayName || 'Someone'}</span>{a.status === 'pending' && <span className="tiny muted">· under review</span>}</div>
            <p>{a.body}</p>
            <div className="advice-answer-actions" onPointerDown={(e) => e.stopPropagation()}>
              <button className={`helpful-btn ${a.reactions.mine === 'helpful' ? 'on' : ''}`} onClick={() => helpful(a)} aria-pressed={a.reactions.mine === 'helpful'} disabled={a.status !== 'published'}>
                💡 Helpful <b>{compact(a.reactions.counts.helpful || 0)}</b>
              </button>
              {a.reactions.counts.relatable > 0 && <span className="tiny muted">🫶 {compact(a.reactions.counts.relatable)} relate</span>}
              <span className="grow" />
              {!a.isMine && user && <button className="icon-btn sm" aria-label="Report answer" title="Report answer" onClick={() => setReporting({ type: 'comment', id: a.id })}><Icon name="flag" size={15} /></button>}
            </div>
          </div>
        ))}
      </section>

      <form className="advice-reply" onSubmit={answer} onPointerDown={(e) => e.stopPropagation()}>
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={user ? 'What would you tell them?' : 'Log in to answer'} maxLength={2000} rows={2} aria-label="Your answer" onFocus={() => { if (!user) login(); }} />
        <div className="row between gap-8">
          <span className="tiny muted"><Icon name="ghost" size={13} /> Answers are anonymous</span>
          <button className="btn advice-btn btn-sm" disabled={sending || !draft.trim()}>{sending ? 'Posting…' : 'Answer'}</button>
        </div>
      </form>

      <span onClick={(e) => e.stopPropagation()}>
        <ReportDialog open={!!reporting} onClose={() => setReporting(null)} targetType={reporting?.type || 'post'} targetId={reporting?.id} label={reporting?.type === 'comment' ? 'answer' : 'question'}
          onReported={(r) => { if (r?.hidden && reporting?.type === 'post') onRemove(q); }} />
        <Modal open={!!support} onClose={() => setSupport(null)} title="We’re here for you">{support && <CrisisCard resources={support} />}</Modal>
      </span>
    </article>
  );
}

/** Ask a question: always anonymous, always moderated. */
export function AskAdvice() {
  const navigate = useNavigate();
  const { toast, error } = useToast();
  const [topic, setTopic] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [support, setSupport] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    if (!topic) return error('Pick a topic for your question.');
    if (title.trim().length < 5) return error('Write your question (at least a few words).');
    setBusy(true);
    try {
      const r = await api.post('/posts', { categorySlug: 'advice-corner', purpose: 'advice', type: 'advice', title: title.trim(), body: body.trim(), tags: [topic], anon: true });
      if (r.support) { setSupport(r.support); return; }
      toast(r.moderation?.held ? (r.moderation.message || 'Your question is being reviewed before it appears.') : 'Question posted anonymously');
      navigate(`/p/${r.post.id}`, { replace: true });
    } catch (err) { error(err); } finally { setBusy(false); }
  };
  return (
    <main className="main-col advice-page">
      <div className="pad-x">
        <div className="row gap-8 mb-12" style={{ paddingTop: 8 }}>
          <button className="icon-btn" onClick={() => navigate(-1)} aria-label="Back"><Icon name="left" /></button>
          <b>Ask Advice Corner</b>
        </div>
        <form className="card advice-card ask-card" onSubmit={submit}>
          <p className="notice info"><Icon name="ghost" size={18} /><span>Your question is always posted <b>anonymously</b>. The panel answers, and other people can too (<Link to="/privacy" className="bold">how it works</Link>). It’s checked against the <Link to="/guidelines" className="bold">guidelines</Link>, so don’t include names, schools or contact details.</span></p>
          <div className="field mt-16">
            <label>Topic</label>
            <div className="topic-strip wrap">
              {ADVICE_TOPICS.map((t) => <button type="button" key={t.key} className={`topic-chip ${topic === t.key ? 'on' : ''}`} onClick={() => setTopic(t.key)} aria-pressed={topic === t.key}>{t.emoji} {t.label}</button>)}
            </div>
          </div>
          <div className="field">
            <label htmlFor="aq">Your question</label>
            <input id="aq" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. How do I tell my friend I need space?" maxLength={140} />
          </div>
          <div className="field">
            <label htmlFor="ab">More details <span className="muted">(optional)</span></label>
            <textarea id="ab" className="input" rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="What’s going on? What have you tried?" maxLength={2000} />
          </div>
          <button className="btn advice-btn btn-lg btn-block" disabled={busy}>{busy ? 'Posting…' : 'Summon the panel'}</button>
        </form>
      </div>
      <Modal open={!!support} onClose={() => navigate('/advice?sort=new', { replace: true })} title="We’re here for you">
        {support && <CrisisCard resources={support} />}
        <button className="btn btn-primary btn-block mt-16" onClick={() => navigate('/advice?sort=new', { replace: true })}>Back to Advice Corner</button>
      </Modal>
    </main>
  );
}
