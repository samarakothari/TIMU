import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import Icon from './Icon';
import { Avatar, UserName, Menu, MenuItem, MenuSep, RichText, Lightbox, useConfirm, Modal } from './ui';
import { ReactionButton } from './Reactions';
import ReportDialog from './ReportDialog';
import { api, mediaUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PURPOSE_MAP, TYPE_MAP, REACTIONS } from '../lib/constants';
import { timeAgo, fullDate, compact, timeLeft } from '../lib/format';

export function PostMeta({ post }) {
  return (
    <span className="meta">
      {post.category && (
        <Link to={`/c/${post.category.slug}`} onClick={(e) => e.stopPropagation()} className="space-tag" style={{ '--c': post.category.color || '#d946ef' }} title={`Category: ${post.category.name}`}>{post.category.emoji} {post.category.name}</Link>
      )}
      {post.community && (
        <Link to={`/communities/${post.community.slug}`} onClick={(e) => e.stopPropagation()} className="space-tag" style={{ '--c': post.community.color || '#8b5cf6' }} title={`Community: ${post.community.name}`}>{post.community.emoji} {post.community.name}</Link>
      )}
      {(post.community || post.category) && <span>·</span>}
      <time dateTime={post.createdAt} title={fullDate(post.createdAt)}>{timeAgo(post.createdAt)}</time>
      {post.editedAt && <span title={`Edited ${fullDate(post.editedAt)}`}>· edited</span>}
    </span>
  );
}

export function Poll({ post, onChange }) {
  const { user } = useAuth();
  const { error } = useToast();
  const [busy, setBusy] = useState(false);
  const poll = post.poll;
  if (!poll) return null;
  const voted = !!poll.myVote;
  const reveal = voted || poll.closed || post.isMine;
  const vote = async (optionId) => {
    if (!user) return error('Log in to vote.');
    if (voted || poll.closed || busy) return;
    setBusy(true);
    try {
      const r = await api.post(`/posts/${post.id}/vote`, { optionId });
      onChange?.({ ...post, poll: r.poll });
    } catch (e) { error(e); } finally { setBusy(false); }
  };
  return (
    <div className="poll" onClick={(e) => e.stopPropagation()}>
      {poll.options.map((o) => (
        <button key={o.id} className={`poll-opt ${poll.myVote === o.id ? 'mine' : ''}`} disabled={voted || poll.closed || busy} onClick={() => vote(o.id)} aria-pressed={poll.myVote === o.id}>
          {reveal && <motion.span className="fill" initial={{ width: 0 }} animate={{ width: `${o.pct || 0}%` }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }} />}
          <span className="row gap-6">{poll.myVote === o.id && <Icon name="check" size={16} />}{o.label}</span>
          {reveal && <span className="bold">{o.pct ?? 0}%</span>}
        </button>
      ))}
      <div className="tiny muted">{compact(poll.totalVotes)} vote{poll.totalVotes === 1 ? '' : 's'} · {poll.closed ? 'Final results' : timeLeft(poll.endsAt)}{!reveal && ' · vote to see results'}</div>
    </div>
  );
}

export function ImageGrid({ images }) {
  const [open, setOpen] = useState(null);
  if (!images?.length) return null;
  return (
    <>
      <div className={`post-images n${Math.min(images.length, 4)}`} onClick={(e) => e.stopPropagation()}>
        {images.slice(0, 4).map((img) => <img key={img.url} src={mediaUrl(img.url)} alt="" loading="lazy" width={img.width} height={img.height} onClick={() => setOpen(mediaUrl(img.url))} />)}
      </div>
      {open && <Lightbox src={open} onClose={() => setOpen(null)} />}
    </>
  );
}

export async function sharePost(post, toast) {
  const url = `${window.location.origin}/p/${post.id}`;
  const title = post.title || 'A post on TIMU';
  api.post(`/posts/${post.id}/share`).catch(() => {});
  try {
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ title, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    toast('Link copied');
  } catch { /* cancelled */ }
}

/** Five one-tap reaction buttons with their counts (used on one-at-a-time cards). */
export function QuickReactions({ reactions, onReact, disabled }) {
  return (
    <div className="quick-reacts" role="group" aria-label="React">
      {REACTIONS.map((r) => (
        <button key={r.key} type="button" disabled={disabled} className={`qr ${reactions.mine === r.key ? 'on' : ''}`} onClick={() => onReact(reactions.mine === r.key ? null : r.key)}
          aria-pressed={reactions.mine === r.key} aria-label={`${r.label} (${reactions.counts[r.key] || 0})`} title={r.label}>
          <span className="em">{r.emoji}</span><span className="n">{compact(reactions.counts[r.key] || 0)}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * A post. `deck` is the one-at-a-time version: it never opens on tap (so it can
 * be swiped) and shows the five reactions as one-tap buttons.
 */
export default function PostCard({ post: initial, onChange, onRemove, full = false, hideCommunity = false, deck = false }) {
  const [local, setLocal] = useState(initial);
  const post = onChange ? initial : local;
  const update = (p) => (onChange ? onChange(p) : setLocal(p));
  const { user } = useAuth();
  const { toast, error } = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [reporting, setReporting] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [modRemove, setModRemove] = useState(false);
  const [modReason, setModReason] = useState('');

  const needsLogin = () => { if (!user) { toast('Log in or sign up to join the conversation'); navigate('/login'); return true; } return false; };

  const react = async (kind) => {
    if (needsLogin()) return;
    const prev = post.reactions;
    const counts = { ...prev.counts };
    if (prev.mine) counts[prev.mine] = Math.max(0, counts[prev.mine] - 1);
    if (kind) counts[kind] = (counts[kind] || 0) + 1;
    update({ ...post, reactions: { counts, mine: kind, total: prev.total + (kind ? 1 : 0) - (prev.mine ? 1 : 0) } });
    try {
      const r = await api.post(`/posts/${post.id}/react`, { kind });
      update({ ...post, reactions: r.reactions });
    } catch (e) { update({ ...post, reactions: prev }); error(e); }
  };
  const bookmark = async () => {
    if (needsLogin()) return;
    update({ ...post, bookmarked: !post.bookmarked });
    try {
      const r = await api.post(`/posts/${post.id}/bookmark`);
      update({ ...post, bookmarked: r.bookmarked });
      toast(r.bookmarked ? 'Saved to bookmarks' : 'Removed from bookmarks');
    } catch (e) { update(post); error(e); }
  };
  const del = async () => {
    if (!(await confirm({ title: 'Delete this post?', body: 'It will be removed for everyone. This can’t be undone.', confirmLabel: 'Delete', danger: true }))) return;
    try { await api.del(`/posts/${post.id}`); toast('Post deleted'); onRemove?.(post); if (full) navigate(-1); } catch (e) { error(e); }
  };
  const authorAction = async (action) => {
    const who = post.isAnon ? 'this anonymous poster' : post.author.displayName;
    const ok = await confirm({
      title: action === 'block' ? `Block ${who}?` : `Hide posts from ${who}?`,
      body: action === 'block'
        ? `You won’t see ${post.isAnon ? 'their anonymous posts or comments' : 'their posts or comments'}, and they can’t interact with yours. ${post.isAnon ? 'Their identity stays private — even from you.' : 'They won’t be notified.'}`
        : 'Their posts won’t show up in your feeds. They won’t know.',
      confirmLabel: action === 'block' ? 'Block' : 'Hide posts', danger: action === 'block',
    });
    if (!ok) return;
    try {
      await api.post(`/posts/${post.id}/author-action`, { action });
      toast(action === 'block' ? 'Blocked. Manage this in Settings → Privacy.' : 'You won’t see their posts anymore.');
      onRemove?.(post);
    } catch (e) { error(e); }
  };
  const pin = async () => {
    try { const r = await api.post(`/posts/${post.id}/pin`, { pinned: !post.pinned }); update({ ...post, pinned: r.pinned }); toast(r.pinned ? 'Pinned to community' : 'Unpinned'); } catch (e) { error(e); }
  };
  const doModRemove = async () => {
    try {
      await api.post(`/communities/${post.community.slug}/remove`, { type: 'post', id: post.id, reason: modReason || 'Breaks community rules' });
      toast('Post removed'); setModRemove(false); onRemove?.(post);
    } catch (e) { error(e); }
  };
  const muteWordsOff = () => setRevealed(true);

  const open = () => { if (!full && !deck) navigate(`/p/${post.id}`); };
  const cover = !revealed && !post.isMine && ((post.contentWarning && user?.sensitiveBlur !== false) || post.mutedWordHit);
  const purpose = PURPOSE_MAP[post.purpose];
  const type = TYPE_MAP[post.type];

  return (
    <article className={`card post-card ${deck ? 'deck-card' : full ? '' : 'flush-mobile'}`} onClick={open} style={{ cursor: full || deck ? 'default' : 'pointer', '--cat': post.category?.color || post.community?.color || '#d946ef' }} aria-label={post.title || 'Post'}>
      {post.pinned && <div className="pinned-label"><Icon name="pin" size={14} /> Pinned by moderators</div>}
      <header className="post-head">
        {post.author?.anon ? <Avatar user={post.author} size={40} /> : <Link to={`/u/${post.author?.username}`} onClick={(e) => e.stopPropagation()}><Avatar user={post.author} size={40} /></Link>}
        <div className="post-author grow">
          <span className="name"><UserName user={post.author} />{post.isDemo && !post.author?.isDemo && <span className="badge-demo">Demo</span>}</span>
          {!hideCommunity ? <PostMeta post={post} /> : <span className="meta"><time title={fullDate(post.createdAt)}>{timeAgo(post.createdAt)}</time>{post.editedAt && <span>· edited</span>}</span>}
        </div>
        <Menu trigger={<button className="icon-btn sm" aria-label="More options"><Icon name="more" size={20} /></button>}>
          <MenuItem icon="link" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/p/${post.id}`); toast('Link copied'); }}>Copy link</MenuItem>
          {post.isMine && <MenuItem icon="edit" to={`/create?edit=${post.id}`}>Edit post</MenuItem>}
          {post.isMine && <MenuItem icon="trash" danger onClick={del}>Delete post</MenuItem>}
          {post.canModerate && post.community && <><MenuSep /><MenuItem icon="pin" onClick={pin}>{post.pinned ? 'Unpin' : 'Pin to community'}</MenuItem><MenuItem icon="shield" danger onClick={() => setModRemove(true)}>Remove (moderator)</MenuItem></>}
          {!post.isMine && user && (
            <>
              <MenuSep />
              <MenuItem icon="eyeOff" onClick={() => authorAction('mute')}>Hide posts from {post.isAnon ? 'this poster' : `@${post.author?.username}`}</MenuItem>
              <MenuItem icon="block" onClick={() => authorAction('block')}>Block {post.isAnon ? 'this poster' : `@${post.author?.username}`}</MenuItem>
              <MenuItem icon="flag" danger onClick={() => setReporting(true)}>Report post</MenuItem>
            </>
          )}
          {!user && <MenuItem icon="flag" to="/login">Log in to report</MenuItem>}
        </Menu>
      </header>

      {(post.status === 'pending' || post.status === 'removed') && post.isMine && (
        <div className={`notice ${post.status === 'removed' ? 'danger' : 'warn'} mt-12`}>
          <Icon name={post.status === 'removed' ? 'shield' : 'clock'} size={18} />
          <span>{post.status === 'removed' ? <>Removed by moderators{post.removedReason ? `: ${post.removedReason}` : ''}. Only you can see this. <Link to="/settings/standing" className="bold">Appeal</Link></> : 'Under review — only you can see this until a moderator approves it.'}</span>
        </div>
      )}

      <div className="post-labels">
        {purpose && <span className={`purpose-pill p-${post.purpose}`}>{purpose.emoji} {purpose.label}</span>}
        {type && post.type !== 'text' && <span className="purpose-pill">{type.emoji} {type.label}</span>}
        {post.isAnon && post.isMine && <span className="purpose-pill" title="Only you can see that this is yours"><Icon name="ghost" size={13} /> Posted anonymously</span>}
      </div>

      {cover ? (
        <div className="cw-cover" onClick={(e) => e.stopPropagation()}>
          <Icon name="eyeOff" />
          <b>{post.mutedWordHit ? 'Hidden because it contains a word you muted' : 'Sensitive topic'}</b>
          <span className="small muted">{post.mutedWordHit ? 'Change muted words in Settings → Privacy.' : 'This post talks about something that may be hard to read.'}</span>
          <button className="btn btn-soft btn-sm" onClick={muteWordsOff}>Show post</button>
        </div>
      ) : (
        <>
          {post.title && <h2 className="post-title">{post.title}</h2>}
          {post.body && <RichText text={post.body} className={`post-body ${!post.title && full ? 'lg' : ''}`} />}
          {post.truncated && (deck ? <Link to={`/p/${post.id}`} className="read-more">Read the whole post →</Link> : <span className="read-more">Read more</span>)}
          <ImageGrid images={post.images} />
          <Poll post={post} onChange={update} />
          {post.tags?.length > 0 && <div className="post-tags">{post.tags.map((t) => <Link key={t} to={`/tags/${t}`} className="tag" onClick={(e) => e.stopPropagation()}>#{t}</Link>)}</div>}
        </>
      )}

      <footer className="post-actions" onClick={(e) => e.stopPropagation()}>
        {deck ? <QuickReactions reactions={post.reactions} onReact={react} disabled={post.status !== 'published'} /> : <ReactionButton reactions={post.reactions} onReact={react} disabled={post.status !== 'published'} />}
        {deck && <span className="deck-break" />}
        <Link to={`/p/${post.id}#comments`} className="act" aria-label={`${post.commentsCount} comments`}><Icon name="comment" size={19} />{post.commentsCount ? compact(post.commentsCount) : full ? '' : 'Reply'}</Link>
        <button className="act" onClick={() => sharePost(post, toast)} aria-label="Share"><Icon name="share" size={19} /></button>
        <span className="act-spacer" />
        <button className={`act ${post.bookmarked ? 'on' : ''}`} onClick={bookmark} aria-label={post.bookmarked ? 'Remove bookmark' : 'Bookmark'} aria-pressed={post.bookmarked}>
          <motion.span key={String(post.bookmarked)} initial={{ scale: 0.6 }} animate={{ scale: 1 }} style={{ display: 'inline-flex' }}><Icon name={post.bookmarked ? 'bookmarkFill' : 'bookmark'} size={19} /></motion.span>
        </button>
      </footer>

      <span onClick={(e) => e.stopPropagation()}>
        <ReportDialog open={reporting} onClose={() => setReporting(false)} targetType="post" targetId={post.id} label="post" onReported={(r) => { if (r?.hidden) onRemove?.(post); }} />
        <Modal open={modRemove} onClose={() => setModRemove(false)} title="Remove post"
          footer={<><button className="btn btn-soft" onClick={() => setModRemove(false)}>Cancel</button><button className="btn btn-danger" onClick={doModRemove}>Remove</button></>}>
          <div className="field"><label htmlFor="mr">Reason (shared with the author)</label><input id="mr" className="input" value={modReason} onChange={(e) => setModReason(e.target.value)} placeholder="e.g. Off-topic for this community" maxLength={200} /></div>
        </Modal>
      </span>
    </article>
  );
}
