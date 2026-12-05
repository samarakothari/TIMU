import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Icon from './Icon';
import { Avatar, UserName, Menu, MenuItem, RichText, Spinner, useConfirm, CrisisCard, Switch } from './ui';
import { ReactionButton } from './Reactions';
import ReportDialog from './ReportDialog';
import { api, qs } from '../api/client';
import { getSocket } from '../api/socket';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { timeAgo, fullDate, plural } from '../lib/format';

const mapTree = (list, id, fn) => list.map((c) => {
  if (c.id === id) return fn(c);
  if (c.replies?.items?.length) return { ...c, replies: { ...c.replies, items: mapTree(c.replies.items, id, fn) } };
  return c;
});
const findIn = (list, id) => {
  for (const c of list) {
    if (c.id === id) return c;
    const f = c.replies?.items && findIn(c.replies.items, id);
    if (f) return f;
  }
  return null;
};

export function CommentComposer({ post, parent, onPosted, autoFocus, onCancel, placeholder }) {
  const { user } = useAuth();
  const { error } = useToast();
  const navigate = useNavigate();
  const [body, setBody] = useState(parent ? '' : '');
  const [anon, setAnon] = useState(false);
  const [busy, setBusy] = useState(false);
  const [support, setSupport] = useState(null);
  const ta = useRef(null);
  const forcedAnon = post.isAnon && post.isMine;

  useEffect(() => { if (autoFocus) ta.current?.focus(); }, [autoFocus]);
  const grow = (el) => { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 240)}px`; };

  if (!user) {
    return <div className="card card-pad row between gap-12"><span className="muted">Join the conversation</span><button className="btn btn-primary btn-sm" onClick={() => navigate('/signup')}>Sign up</button></div>;
  }
  const submit = async (e) => {
    e?.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    try {
      const r = await api.post(`/posts/${post.id}/comments`, { body, parentId: parent?.id, anon: forcedAnon || anon });
      setBody('');
      if (ta.current) ta.current.style.height = 'auto';
      if (r.support) setSupport(r.support);
      if (r.moderation?.held) error(r.moderation.message || 'Your comment is waiting for review.');
      onPosted?.(r.comment);
    } catch (err) { error(err); } finally { setBusy(false); }
  };
  return (
    <div className="stack gap-8">
      <form className="composer-mini" onSubmit={submit}>
        {!parent && <Avatar user={forcedAnon || anon ? { anon: true, emoji: '👻', color: '#8b5cf6' } : user} size={36} />}
        <div className="composer-box">
          <textarea ref={ta} rows={1} value={body} maxLength={2000} placeholder={placeholder || (parent ? `Reply to ${parent.author?.displayName || 'comment'}…` : 'Add a kind, thoughtful comment…')}
            onChange={(e) => { setBody(e.target.value); grow(e.target); }} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(e); }} aria-label="Write a comment" />
          {(body || parent) && (
            <div className="bar">
              {forcedAnon ? <span className="tiny muted row gap-4"><Icon name="ghost" size={14} /> You’ll appear as {post.author.displayName} (OP)</span> : (
                <label className="row gap-8 tiny muted" style={{ cursor: 'pointer' }}><Switch checked={anon} onChange={setAnon} label="Comment anonymously" /> Anonymous</label>
              )}
              <div className="row gap-6">
                {onCancel && <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>}
                <button className="btn btn-primary btn-sm" disabled={!body.trim() || busy}>{busy ? 'Posting…' : parent ? 'Reply' : 'Comment'}</button>
              </div>
            </div>
          )}
        </div>
      </form>
      {support && <CrisisCard resources={support} onClose={() => setSupport(null)} />}
    </div>
  );
}

function Comment({ c, post, setList, highlight, seen, onCount }) {
  const { user } = useAuth();
  const { toast, error } = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(c.body || '');
  const [reporting, setReporting] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const removed = !c.body;
  const shownReplies = c.replies?.items || [];
  const remaining = c.repliesCount - shownReplies.length;

  const update = (fn) => setList((list) => mapTree(list, c.id, fn));
  const react = async (kind) => {
    if (!user) return navigate('/login');
    const prev = c.reactions;
    try {
      const r = await api.post(`/comments/${c.id}/react`, { kind });
      update((x) => ({ ...x, reactions: r.reactions }));
    } catch (e) { update((x) => ({ ...x, reactions: prev })); error(e); }
  };
  const save = async () => {
    try {
      const r = await api.patch(`/comments/${c.id}`, { body: draft });
      update((x) => ({ ...x, body: r.comment.body, editedAt: r.comment.editedAt, status: r.comment.status }));
      setEditing(false);
    } catch (e) { error(e); }
  };
  const del = async () => {
    if (!(await confirm({ title: 'Delete comment?', body: 'This can’t be undone.', confirmLabel: 'Delete', danger: true }))) return;
    try {
      await api.del(`/comments/${c.id}`);
      update((x) => ({ ...x, body: null, status: 'deleted', author: null, isMine: false }));
      toast('Comment deleted');
    } catch (e) { error(e); }
  };
  const loadReplies = async () => {
    setLoadingMore(true);
    try {
      const r = await api.get(`/posts/${post.id}/comments${qs({ parent: c.id, cursor: shownReplies.length, limit: 20 })}`);
      update((x) => {
        const seen = new Set((x.replies?.items || []).map((y) => y.id));
        return { ...x, replies: { items: [...(x.replies?.items || []), ...r.items.filter((y) => !seen.has(y.id))], nextCursor: r.nextCursor } };
      });
    } catch (e) { error(e); } finally { setLoadingMore(false); }
  };
  const onReplyPosted = (reply) => {
    setReplying(false);
    if (seen.current.has(reply.id)) { setList((list) => mapTree(list, reply.id, () => reply)); return; }
    seen.current.add(reply.id);
    onCount?.(1);
    update((x) => ({ ...x, repliesCount: x.repliesCount + 1, replies: { ...(x.replies || {}), items: [...(x.replies?.items || []), reply] } }));
  };

  if (removed && !c.repliesCount) return null;
  return (
    <motion.div className="comment" id={`c-${c.id}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
      {c.author ? <Avatar user={c.author} size={c.depth ? 28 : 34} /> : <span className="avatar" style={{ width: c.depth ? 28 : 34, height: c.depth ? 28 : 34, background: 'var(--surface-3)' }} />}
      <div className="comment-main">
        <div className={`comment-bubble ${c.author?.isOp ? 'op' : ''} ${highlight === c.id ? 'hl' : ''}`}>
          <div className="comment-head">
            <span className="name">{c.author ? <UserName user={c.author} /> : <span className="muted">[deleted]</span>}</span>
            {c.author?.isOp && <span className="badge-op">OP</span>}
            <span className="muted" title={fullDate(c.createdAt)}>{timeAgo(c.createdAt)}</span>
            {c.editedAt && <span className="muted">· edited</span>}
            {c.status === 'pending' && <span className="status-pill pending">Under review</span>}
          </div>
          {editing ? (
            <div className="stack gap-6 mt-4" style={{ minWidth: 'min(480px, 70vw)' }}>
              <textarea className="textarea" rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} autoFocus />
              <div className="row gap-6"><button className="btn btn-primary btn-sm" onClick={save} disabled={!draft.trim()}>Save</button><button className="btn btn-ghost btn-sm" onClick={() => { setEditing(false); setDraft(c.body); }}>Cancel</button></div>
            </div>
          ) : removed ? <div className="comment-body removed">{c.status === 'removed' ? 'Removed by moderators' : 'Comment deleted'}</div>
            : c.mutedWordHit ? <div className="comment-body removed">Hidden (contains a muted word)</div>
              : <RichText text={c.body} className="comment-body" />}
        </div>
        {!removed && !editing && (
          <div className="comment-actions">
            <ReactionButton comment reactions={c.reactions} onReact={react} size="sm" disabled={c.status !== 'published'} />
            {post.status === 'published' && <button className="act" onClick={() => (user ? setReplying((r) => !r) : navigate('/login'))}>Reply</button>}
            <Menu trigger={<button className="act" aria-label="Comment options"><Icon name="more" size={16} /></button>} width={200}>
              <MenuItem icon="link" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/p/${post.id}#c-${c.id}`); toast('Link copied'); }}>Copy link</MenuItem>
              {c.isMine && <MenuItem icon="edit" onClick={() => setEditing(true)}>Edit</MenuItem>}
              {c.isMine && <MenuItem icon="trash" danger onClick={del}>Delete</MenuItem>}
              {!c.isMine && user && <MenuItem icon="flag" danger onClick={() => setReporting(true)}>Report comment</MenuItem>}
            </Menu>
          </div>
        )}
        <AnimatePresence>
          {replying && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={{ marginTop: 6 }}>
              <CommentComposer post={post} parent={c} autoFocus onPosted={onReplyPosted} onCancel={() => setReplying(false)} />
            </motion.div>
          )}
        </AnimatePresence>
        {(shownReplies.length > 0 || remaining > 0) && (
          <div className="replies">
            {shownReplies.map((r) => <Comment key={r.id} c={r} post={post} setList={setList} highlight={highlight} seen={seen} onCount={onCount} />)}
            {remaining > 0 && (
              <button className="load-more" onClick={loadReplies} disabled={loadingMore}>
                {loadingMore ? <Spinner size={14} /> : <Icon name="down" size={15} />} View {plural(remaining, 'more reply', 'more replies')}
              </button>
            )}
          </div>
        )}
      </div>
      <ReportDialog open={reporting} onClose={() => setReporting(false)} targetType="comment" targetId={c.id} label="comment" />
    </motion.div>
  );
}

export default function Comments({ post, onCount }) {
  const [sort, setSort] = useState('relevant');
  const [list, setList] = useState([]);
  const [next, setNext] = useState(null);
  const [loading, setLoading] = useState(true);
  const [highlight, setHighlight] = useState(null);
  const { error } = useToast();
  const seen = useRef(new Set());

  const load = useCallback(async (cursor = 0) => {
    setLoading(true);
    try {
      const r = await api.get(`/posts/${post.id}/comments${qs({ sort, cursor })}`);
      setList((l) => (cursor ? [...l, ...r.items.filter((x) => !l.some((y) => y.id === x.id))] : r.items));
      setNext(r.nextCursor);
    } catch (e) { error(e); } finally { setLoading(false); }
  }, [post.id, sort, error]);
  useEffect(() => { load(0); }, [load]);

  // Scroll to a linked comment (#c-<id>).
  useEffect(() => {
    const m = window.location.hash.match(/^#c-(.+)$/);
    if (!m || loading) return;
    const el = document.getElementById(`c-${m[1]}`);
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); setHighlight(m[1]); }
  }, [loading]);

  // Live updates from other people.
  useEffect(() => {
    const s = getSocket();
    const watch = () => s.emit('post:watch', post.id);
    // Rooms are lost on reconnect, and comments may have arrived while we weren't subscribed.
    const resync = () => {
      watch();
      api.get(`/posts/${post.id}/comments${qs({ sort })}`).then((r) => setList((l) => {
        const missing = r.items.filter((x) => !findIn(l, x.id));
        return missing.length ? (sort === 'newest' ? [...missing, ...l] : [...l, ...missing]) : l;
      })).catch(() => {});
    };
    watch();
    s.on('connect', resync);
    const onNew = (c) => {
      if (seen.current.has(c.id)) return;
      seen.current.add(c.id);
      setList((l) => {
        if (findIn(l, c.id)) return l;
        if (!c.parentId) return sort === 'newest' ? [{ ...c, isNew: true }, ...l] : [...l, c];
        return mapTree(l, c.parentId, (p) => ({ ...p, repliesCount: p.repliesCount + 1, replies: { ...(p.replies || {}), items: [...(p.replies?.items || []), c] } }));
      });
      onCount?.(1);
    };
    const onRemoved = ({ id }) => setList((l) => mapTree(l, id, (x) => ({ ...x, body: null, status: 'removed', author: null })));
    const onEdited = ({ id, body }) => setList((l) => mapTree(l, id, (x) => ({ ...x, body, editedAt: new Date().toISOString() })));
    s.on('comment:new', onNew);
    s.on('comment:removed', onRemoved);
    s.on('comment:edited', onEdited);
    return () => { s.emit('post:unwatch', post.id); s.off('connect', resync); s.off('comment:new', onNew); s.off('comment:removed', onRemoved); s.off('comment:edited', onEdited); };
  }, [post.id, sort, onCount]);

  const onPosted = (c) => {
    if (seen.current.has(c.id)) { setList((l) => mapTree(l, c.id, () => c)); return; }
    seen.current.add(c.id);
    setList((l) => (findIn(l, c.id) ? l : [c, ...l]));
    onCount?.(1);
  };

  return (
    <section id="comments" className="stack gap-12">
      <div className="row between">
        <h2 className="h-sec">Discussion</h2>
        <div className="seg" role="radiogroup" aria-label="Sort comments">
          {[['relevant', 'Most relevant'], ['newest', 'Newest']].map(([k, l]) => <button key={k} className={sort === k ? 'active' : ''} onClick={() => setSort(k)} role="radio" aria-checked={sort === k}>{l}</button>)}
        </div>
      </div>
      {post.status === 'published' && <CommentComposer post={post} onPosted={onPosted} />}
      <div className="thread">
        {list.map((c) => <Comment key={c.id} c={c} post={post} setList={setList} highlight={highlight} seen={seen} onCount={onCount} />)}
      </div>
      {loading && <div className="row center" style={{ padding: 16 }}><Spinner /></div>}
      {!loading && !list.length && <p className="muted small" style={{ textAlign: 'center', padding: '20px 0' }}>No comments yet — start the conversation 💬</p>}
      {next != null && !loading && <button className="btn btn-soft" onClick={() => load(next)}>Load more comments</button>}
      <p className="tiny muted" style={{ textAlign: 'center' }}>Be kind. Disagree with ideas, not people. <Link to="/guidelines" className="bold">Community Guidelines</Link></p>
    </section>
  );
}
