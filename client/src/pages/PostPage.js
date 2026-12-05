import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icon';
import PostCard from '../components/PostCard';
import Comments from '../components/Comments';
import { PageLoading, Empty, CrisisCard } from '../components/ui';
import { ReactionBreakdown } from '../components/Reactions';
import { api, qs } from '../api/client';
import { getSocket } from '../api/socket';

export default function PostPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [post, setPost] = useState(null);
  const [err, setErr] = useState(null);
  const [related, setRelated] = useState([]);
  const [showSupport, setShowSupport] = useState(false);

  useEffect(() => {
    setPost(null); setErr(null);
    api.get(`/posts/${id}`).then((d) => {
      setPost(d.post);
      document.title = `${d.post.title || d.post.body.slice(0, 50) || 'Post'} · TIMU`;
      if (d.post.category) api.get(`/feed${qs({ tab: 'trending', category: d.post.category.slug, limit: 4, window: 'month' })}`).then((r) => setRelated(r.items.filter((p) => p.id !== d.post.id).slice(0, 3))).catch(() => {});
    }).catch(setErr);
    return () => { document.title = 'TIMU'; };
  }, [id]);

  useEffect(() => {
    const s = getSocket();
    const onReact = (d) => { if (d.postId === id) setPost((p) => (p ? { ...p, reactions: { ...p.reactions, counts: { ...p.reactions.counts, ...d.counts }, total: d.total } } : p)); };
    s.on('post:reactions', onReact);
    return () => s.off('post:reactions', onReact);
  }, [id]);
  const onCount = useCallback((n) => setPost((p) => (p ? { ...p, commentsCount: p.commentsCount + n } : p)), []);

  if (err) return <main className="main-col"><Empty emoji="🫥" title="This post isn’t available" action={<Link to="/" className="btn btn-primary">Back to home</Link>}>It may have been deleted, removed for breaking the guidelines, or hidden because of a block.</Empty></main>;
  if (!post) return <main className="main-col"><PageLoading /></main>;
  const vent = post.purpose === 'venting' || post.category?.slug === 'vent-space';
  return (
    <main className="main-col">
      <div className="row gap-8 pad-x mb-12" style={{ paddingTop: 8 }}>
        <button className="icon-btn" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} aria-label="Back"><Icon name="left" /></button>
        <span className="bold">Post</span>
      </div>
      <PostCard post={post} onChange={setPost} onRemove={() => navigate('/')} full />
      <div className="pad-x mt-12 stack gap-12">
        <ReactionBreakdown reactions={post.reactions} />
        {vent && (showSupport ? <CrisisCard onClose={() => setShowSupport(false)} /> : (
          <button className="notice info" style={{ width: '100%', textAlign: 'left' }} onClick={() => setShowSupport(true)}>
            <span>💜</span><span>Going through something heavy? <b>See support lines</b> — you don’t have to handle it alone.</span>
          </button>
        ))}
        <div className="card card-pad mt-8"><Comments post={post} onCount={onCount} /></div>
        {related.length > 0 && (
          <section className="mt-16">
            <h2 className="h-sec mb-12">More in {post.category.emoji} {post.category.name}</h2>
            <div className="feed">{related.map((p) => <PostCard key={p.id} post={p} />)}</div>
          </section>
        )}
      </div>
    </main>
  );
}
