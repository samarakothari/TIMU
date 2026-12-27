import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { REACTION_MAP } from '../lib/constants';
import { compact } from '../lib/format';

const nameOf = (p) => (p.author.anon || !p.author.username ? p.author.displayName : `@${p.author.username}`);

/** A TIMU inside a chat bubble or the share window. `to` is left out for previews. */
export function TimuCard({ post, preview }) {
  const [shown, setShown] = useState(!post?.contentWarning);
  if (!post) return <div className="tcard gone">This TIMU isn’t available any more. Some mess-ups clean up after themselves.</div>;
  const top = Object.entries(post.reactions?.counts || {}).filter(([k, n]) => n > 0 && REACTION_MAP[k]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const inner = (
    <>
      <span className="tcard-top">
        {post.category && <span className="tcard-cat" style={{ '--c': post.category.color }}>{post.category.emoji} {post.category.name}</span>}
        <span className="tcard-who truncate">{nameOf(post)}</span>
      </span>
      {shown ? (
        <>
          {post.title && <b className="tcard-title">{post.title}</b>}
          {post.body && <span className="tcard-body">{post.body}</span>}
        </>
      ) : <span className="tcard-body muted">Sensitive topic. Open it to read.</span>}
      <span className="tcard-foot">
        {top.length > 0 && <span>{top.map(([k]) => REACTION_MAP[k].emoji).join('')} {compact(post.reactions.total)}</span>}
        {!preview && <span className="tcard-open">Open TIMU →</span>}
      </span>
    </>
  );
  if (preview) return <div className="tcard">{inner}</div>;
  return <Link className="tcard" to={`/p/${post.id}`} onClick={() => setShown(true)} aria-label={`Open TIMU: ${post.title || post.body?.slice(0, 60) || ''}`}>{inner}</Link>;
}

/** One voice from the advice panel, with the question it answered. */
export function AnswerCard({ answer, preview }) {
  if (!answer) return <div className="tcard gone">This advice isn’t available any more.</div>;
  const q = answer.question;
  const inner = (
    <>
      <span className="tcard-top"><span className="tcard-cat advice">{answer.emoji} {answer.persona}</span></span>
      {q && <span className="tcard-q">“{q.title || q.body}”</span>}
      <b className="tcard-title">{answer.title}</b>
      <span className="tcard-body">{answer.opener} {answer.advice}</span>
      {!preview && <span className="tcard-foot"><span className="tcard-open">Hear the other voices →</span></span>}
    </>
  );
  if (preview) return <div className="tcard">{inner}</div>;
  return <Link className="tcard" to={`/p/${answer.postId}`}>{inner}</Link>;
}
