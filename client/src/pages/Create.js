import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon';
import { Avatar, Switch, Modal, CrisisCard, PageLoading } from '../components/ui';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { clearDraft, readDraft, saveDraft } from '../lib/draft';
import { TIMU_CATEGORY } from '../lib/constants';

export default function Create() {
  const { user } = useAuth();
  const { toast, error } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const editId = params.get('edit');
  const [loading, setLoading] = useState(!!editId);
  const [existing, setExisting] = useState(null);
  const [cats, setCats] = useState([]);
  const [prompt, setPrompt] = useState(null);
  const [f, setF] = useState({ title: '', body: '', tags: [], anon: false, categorySlug: params.get('category') || TIMU_CATEGORY, ...(editId ? {} : readDraft()?.post) });
  useEffect(() => { if (user) clearDraft(); }, [user]);
  const [tagDraft, setTagDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [support, setSupport] = useState(null);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    api.get('/categories').then((d) => setCats(d.categories)).catch(() => {});
    const pid = params.get('prompt');
    if (pid) api.get('/prompts/today').then((d) => { if (String(d.prompt.id) === pid) setPrompt(d.prompt); }).catch(() => {});
  }, [params]);

  useEffect(() => {
    if (!editId) return;
    api.get(`/posts/${editId}`).then(({ post }) => {
      if (!post.isMine) { navigate(`/p/${editId}`, { replace: true }); return; }
      setExisting(post);
      setF((s) => ({ ...s, title: post.title, body: post.body, tags: post.tags, anon: post.isAnon, categorySlug: post.category?.slug || TIMU_CATEGORY }));
    }).catch((e) => { error(e); navigate('/create', { replace: true }); }).finally(() => setLoading(false));
  }, [editId, navigate, error]);

  const isDraft = existing?.status === 'draft';
  const editingPublished = existing && !isDraft;

  const addTag = (raw) => {
    const t = raw.trim().replace(/^#/, '').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 30);
    if (t && !f.tags.includes(t) && f.tags.length < 6) set('tags', [...f.tags, t]);
    setTagDraft('');
  };
  // Purpose and type are no longer asked for: TIMUs are for laughs, everything else is "sharing".
  const purpose = existing?.purpose || (f.categorySlug === TIMU_CATEGORY ? 'laugh' : 'sharing');

  const submit = async () => {
    setErr('');
    const tags = tagDraft.trim() ? [...new Set([...f.tags, tagDraft.trim().replace(/^#/, '').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 30)])].filter(Boolean).slice(0, 6) : f.tags;
    if (!f.body.trim() && !f.title.trim()) { setErr('Write something first.'); return; }
    if (!user) {
      saveDraft({ post: { body: f.body, tags, anon: f.anon, categorySlug: f.categorySlug }, search: window.location.search });
      toast('Almost there. Make an account and your post will be waiting.');
      navigate('/signup');
      return;
    }
    setBusy(true);
    try {
      let r;
      const edit = { title: f.title, body: f.body, tags, purpose, categorySlug: f.categorySlug };
      if (editingPublished) r = await api.patch(`/posts/${existing.id}`, edit);
      else if (isDraft) { await api.patch(`/posts/${existing.id}`, edit); r = await api.post(`/posts/${existing.id}/publish`); }
      else r = await api.post('/posts', { ...edit, type: 'text', anon: f.anon, promptId: prompt?.id || null });
      if (r.moderation?.held) toast(r.moderation.message || 'Your post is being reviewed before it appears.');
      else toast(editingPublished ? 'Post updated' : 'Posted! ✨');
      if (r.support) { setSupport({ resources: r.support, postId: r.post.id }); return; }
      navigate(`/p/${r.post.id}`, { replace: true });
    } catch (e) {
      setErr(e.message);
    } finally { setBusy(false); }
  };

  if (loading) return <main className="main-col"><PageLoading /></main>;
  const isTimu = f.categorySlug === TIMU_CATEGORY;

  return (
    <main className="main-col">
      <div className="row between pad-x mb-16" style={{ paddingTop: 8 }}>
        <button className="icon-btn" onClick={() => navigate(-1)} aria-label="Back"><Icon name="left" /></button>
        <h1 className="h-sec">{editingPublished ? 'Edit post' : 'New post'}</h1>
        <span style={{ width: 38 }} />
      </div>

      <div className="stack gap-12 pad-x">
        {err && <div className="form-error" role="alert"><Icon name="alert" size={18} />{err}</div>}
        {prompt && <div className="prompt-card"><div className="eyebrow">Answering today’s prompt</div><h3 style={{ marginBottom: 0 }}>{prompt.text}</h3></div>}

        <section className="card composer simple-composer">
          <div className="composer-head">
            <Avatar user={f.anon ? { anon: true, emoji: '👻', color: '#8b5cf6' } : user || { emoji: '🤦', color: '#e84bd1' }} size={36} />
            <div className="grow" style={{ minWidth: 0 }}>
              <b className="small">{f.anon ? 'Anonymous' : user?.displayName || 'You'}</b>
              <div className="tiny muted">in{' '}
                <select className="cat-select" value={f.categorySlug} onChange={(e) => set('categorySlug', e.target.value)} aria-label="Category">
                  {(cats.length ? cats : [{ slug: TIMU_CATEGORY, emoji: '🤦', name: 'Today I Messed Up' }]).map((c) => <option key={c.slug} value={c.slug}>{c.emoji} {c.name}</option>)}
                </select>
              </div>
            </div>
            {!editingPublished && (
              <label className="anon-switch tiny bold muted">
                👻 Anonymous <Switch checked={f.anon} onChange={(v) => set('anon', v)} label="Post anonymously" />
              </label>
            )}
          </div>

          {existing?.title && <input className="input bare title-in mt-12" value={f.title} maxLength={140} onChange={(e) => set('title', e.target.value)} aria-label="Title" />}
          <textarea className="textarea bare body-in mt-12" autoFocus={!existing} placeholder={isTimu ? 'Today I messed up by…' : 'What’s on your mind?'}
            value={f.body} maxLength={5000} onChange={(e) => set('body', e.target.value)} aria-label="Post text" />

          <div className="tag-input mt-12">
            {f.tags.map((t) => <span key={t} className="tag-chip">#{t}<button onClick={() => set('tags', f.tags.filter((x) => x !== t))} aria-label={`Remove ${t}`}><Icon name="x" size={12} /></button></span>)}
            <input id="tags" value={tagDraft} placeholder={f.tags.length ? 'Add another' : '#tags (optional)'} aria-label="Hashtags" onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => { if (['Enter', ',', ' '].includes(e.key)) { e.preventDefault(); addTag(tagDraft); } if (e.key === 'Backspace' && !tagDraft && f.tags.length) set('tags', f.tags.slice(0, -1)); }}
              onBlur={() => tagDraft && addTag(tagDraft)} disabled={f.tags.length >= 6} />
          </div>
        </section>

        <button className="btn btn-primary btn-lg btn-block" onClick={submit} disabled={busy}>{busy ? 'Posting…' : editingPublished ? 'Save changes' : 'Post'}</button>
        <p className="tiny muted" style={{ textAlign: 'center' }}>Be kind. No contact info or real names. <Link to="/guidelines" className="bold">Guidelines</Link></p>
      </div>

      <Modal open={!!support} onClose={() => navigate(`/p/${support.postId}`, { replace: true })} title="We’re here for you">
        {support && <CrisisCard resources={support.resources} />}
        <p className="small muted mt-12">Your post is live. Our team gets a quiet heads-up when someone might be struggling, so a real person may check in on the post. You’re not in trouble.</p>
        <button className="btn btn-primary btn-block mt-16" onClick={() => navigate(`/p/${support.postId}`, { replace: true })}>See my post</button>
      </Modal>
    </main>
  );
}
