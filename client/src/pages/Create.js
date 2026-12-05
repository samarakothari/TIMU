import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import Icon from '../components/Icon';
import { Avatar, Switch, Modal, CrisisCard, PageLoading, Spinner } from '../components/ui';
import { api, mediaUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PURPOSES, POST_TYPES } from '../lib/constants';

const DEFAULT_PURPOSE = { advice: 'advice', meme: 'laugh', poll: 'discussion', experience: 'sharing', image: 'sharing', text: null };

export default function Create() {
  const { user } = useAuth();
  const { toast, error } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const editId = params.get('edit');
  const [loading, setLoading] = useState(!!editId);
  const [existing, setExisting] = useState(null);
  const [cats, setCats] = useState([]);
  const [comms, setComms] = useState([]);
  const [prompt, setPrompt] = useState(null);
  const [f, setF] = useState({
    type: params.get('type') || 'text', purpose: null, title: '', body: '', tags: [], images: [], anon: false,
    categorySlug: params.get('category') || '', communitySlug: params.get('community') || '',
    pollOptions: ['', ''], pollHours: 24,
  });
  const [tagDraft, setTagDraft] = useState('');
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [catErr, setCatErr] = useState(false);
  const catRef = useRef(null);
  const [support, setSupport] = useState(null);
  const fileRef = useRef(null);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    api.get('/categories').then((d) => setCats(d.categories)).catch(() => {});
    api.get('/communities?mine=true').then((d) => setComms(d.items.filter((c) => c.membership?.status === 'active'))).catch(() => {});
    const pid = params.get('prompt');
    if (pid) api.get('/prompts/today').then((d) => { if (String(d.prompt.id) === pid) { setPrompt(d.prompt); setF((s) => ({ ...s, categorySlug: s.categorySlug || d.prompt.categorySlug || '' })); } }).catch(() => {});
  }, [params]);

  useEffect(() => {
    if (!editId) return;
    api.get(`/posts/${editId}`).then(({ post }) => {
      if (!post.isMine) { navigate(`/p/${editId}`, { replace: true }); return; }
      setExisting(post);
      setF((s) => ({ ...s, type: post.type, purpose: post.purpose, title: post.title, body: post.body, tags: post.tags, images: post.images, anon: post.isAnon, categorySlug: post.category?.slug || '', communitySlug: post.community?.slug || '' }));
    }).catch((e) => { error(e); navigate('/create', { replace: true }); }).finally(() => setLoading(false));
  }, [editId, navigate, error]);

  const isDraft = existing?.status === 'draft';
  const editingPublished = existing && !isDraft;

  const addTag = (raw) => {
    const t = raw.trim().replace(/^#/, '').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 30);
    if (t && !f.tags.includes(t) && f.tags.length < 6) set('tags', [...f.tags, t]);
    setTagDraft('');
  };
  const onFiles = async (files) => {
    const list = [...files].slice(0, 4 - f.images.length);
    for (const file of list) {
      if (file.size > 8 * 1024 * 1024) { error('Images must be 8 MB or smaller.'); continue; }
      setUploading((n) => n + 1);
      try {
        const img = await api.upload(file);
        setF((s) => ({ ...s, images: [...s.images, img].slice(0, 4), type: s.type === 'text' ? 'image' : s.type }));
      } catch (e) { error(e); } finally { setUploading((n) => n - 1); }
    }
  };

  const chooseType = (t) => setF((s) => ({ ...s, type: t, purpose: s.purpose || DEFAULT_PURPOSE[t] || s.purpose }));
  const payload = (draft) => ({
    title: f.title, body: f.body, type: f.type, purpose: f.purpose || 'sharing', tags: f.tags, images: f.images, anon: f.anon,
    categorySlug: f.categorySlug || null, communitySlug: f.communitySlug || null,
    poll: f.type === 'poll' ? { options: f.pollOptions.map((o) => o.trim()).filter(Boolean), durationHours: Number(f.pollHours) } : null,
    promptId: prompt?.id || null, draft,
  });

  const validate = () => {
    if (!f.purpose) return 'Pick what this post is for — it helps people respond the right way.';
    if (f.type === 'poll' && f.pollOptions.filter((o) => o.trim()).length < 2) return 'Polls need at least two options.';
    if (f.type === 'poll' && !f.title.trim()) return 'Add the poll question as the title.';
    if (f.type === 'image' && !f.images.length) return 'Add at least one photo.';
    if (!f.title.trim() && !f.body.trim() && !f.images.length) return 'Write something first.';
    return '';
  };

  const focusCats = () => {
    catRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    catRef.current?.querySelector('button')?.focus({ preventScroll: true });
  };
  const pickCat = (slug) => { set('categorySlug', slug); setCatErr(false); };

  const submit = async (draft = false) => {
    setErr('');
    if (!draft && !f.categorySlug) { setCatErr(true); focusCats(); return; }
    if (!draft) { const v = validate(); if (v) { setErr(v); window.scrollTo({ top: 0, behavior: 'smooth' }); return; } }
    setBusy(true);
    try {
      let r;
      if (editingPublished) {
        r = await api.patch(`/posts/${existing.id}`, { title: f.title, body: f.body, tags: f.tags, purpose: f.purpose, images: f.images, categorySlug: f.categorySlug || null });
      } else if (isDraft) {
        await api.patch(`/posts/${existing.id}`, { title: f.title, body: f.body, tags: f.tags, purpose: f.purpose || 'sharing', images: f.images, categorySlug: f.categorySlug || null });
        r = draft ? { post: existing } : await api.post(`/posts/${existing.id}/publish`);
      } else {
        r = await api.post('/posts', payload(draft));
      }
      if (draft) { toast('Draft saved'); navigate('/drafts'); return; }
      if (r.moderation?.held) toast(r.moderation.message || 'Your post is being reviewed before it appears.');
      else toast(editingPublished ? 'Post updated' : 'Posted! ✨');
      if (r.support) { setSupport({ resources: r.support, postId: r.post.id }); return; }
      navigate(`/p/${r.post.id}`, { replace: true });
    } catch (e) {
      if (e.body?.field === 'categorySlug') { setCatErr(true); focusCats(); return; }
      setErr(e.message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally { setBusy(false); }
  };

  if (loading) return <main className="main-col"><PageLoading /></main>;
  const selectedCat = cats.find((c) => c.slug === f.categorySlug);
  const bodyMax = 5000;

  return (
    <main className="main-col">
      <div className="row between pad-x mb-16" style={{ paddingTop: 8 }}>
        <button className="icon-btn" onClick={() => navigate(-1)} aria-label="Back"><Icon name="left" /></button>
        <h1 className="h-sec">{editingPublished ? 'Edit post' : isDraft ? 'Finish your draft' : 'Create a post'}</h1>
        <Link to="/drafts" className="btn btn-ghost btn-sm">Drafts</Link>
      </div>

      <div className="stack gap-16 pad-x">
        {err && <div className="form-error" role="alert"><Icon name="alert" size={18} />{err}</div>}
        {prompt && <div className="prompt-card"><div className="eyebrow">Answering today’s prompt</div><h3 style={{ marginBottom: 0 }}>{prompt.text}</h3></div>}

        <section ref={catRef} className={`card card-pad cat-picker ${catErr ? 'invalid' : ''}`} style={selectedCat ? { '--c': selectedCat.color } : undefined} aria-labelledby="cat-label">
          <div className="row between wrap gap-8">
            <div id="cat-label" className="label">Choose a category <span className="req">Required</span></div>
            {selectedCat && <span className="tiny muted">Your post will appear in <Link to={`/c/${selectedCat.slug}`} className="bold" style={{ color: selectedCat.color }}>{selectedCat.emoji} {selectedCat.name}</Link></span>}
          </div>
          <div className="cat-grid" role="radiogroup" aria-labelledby="cat-label" aria-invalid={catErr || undefined}>
            {cats.map((c) => (
              <button key={c.slug} type="button" role="radio" aria-checked={f.categorySlug === c.slug} className={`cat-opt ${f.categorySlug === c.slug ? 'active' : ''}`} style={{ '--c': c.color }} onClick={() => pickCat(c.slug)} title={c.description}>
                <span className="em">{c.emoji}</span><b>{c.name}</b>
                {f.categorySlug === c.slug && <span className="tick"><Icon name="check" size={13} stroke={3} /></span>}
              </button>
            ))}
          </div>
          {catErr && <div className="field-error" role="alert"><Icon name="alert" size={16} /> Pick a category so people can find your post. You can change it later.</div>}
          {selectedCat && <p className="tiny muted" style={{ margin: 0 }}>{selectedCat.description}</p>}
          {selectedCat?.sensitive && <div className="notice info"><Icon name="info" size={18} />Vent Space is a gentle place. Posts about heavy topics get a content warning automatically, and crisis resources are always one tap away.</div>}
        </section>

        {!existing && (
          <section>
            <div className="label mb-8">What are you sharing?</div>
            <div className="type-grid">
              {POST_TYPES.map((t) => (
                <button key={t.key} className={`type-btn ${f.type === t.key ? 'active' : ''}`} onClick={() => chooseType(t.key)} aria-pressed={f.type === t.key}>
                  <span className="em">{t.emoji}</span><b>{t.label}</b><span className="tiny muted">{t.hint}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="card composer">
          <div className="row gap-10 mb-12">
            <Avatar user={f.anon ? { anon: true, emoji: '👻', color: '#8b5cf6' } : user} size={40} />
            <div className="grow">
              <b>{f.anon ? 'Anonymous' : user?.displayName}</b>
              <div className="tiny muted">{f.anon ? 'A random name will be generated for this post' : `@${user?.username}`}</div>
            </div>
            {existing && <span className="status-pill neutral">{existing.status === 'draft' ? 'Draft' : 'Published'}</span>}
          </div>
          <input className="input bare title-in" placeholder={f.type === 'poll' ? 'Ask your question…' : f.type === 'advice' ? 'What do you need advice on?' : 'Title (optional)'} value={f.title} maxLength={140} onChange={(e) => set('title', e.target.value)} aria-label="Title" />
          <textarea className="textarea bare body-in mt-8" placeholder={f.categorySlug === 'today-i-messed-up' ? 'Today I messed up by…' : { advice: 'Give some context so people can help…', meme: 'Caption it…', experience: 'Tell the story…', poll: 'Add context (optional)…', image: 'Say something about it…' }[f.type] || 'What’s on your mind? Use @ to mention and # for tags.'}
            value={f.body} maxLength={bodyMax} onChange={(e) => set('body', e.target.value)} aria-label="Post text" />

          {f.type === 'poll' && (
            <div className="stack gap-8 mt-12">
              {f.pollOptions.map((o, i) => (
                <div key={i} className="row gap-8">
                  <input className="input" placeholder={`Option ${i + 1}`} value={o} maxLength={80} onChange={(e) => set('pollOptions', f.pollOptions.map((x, j) => (j === i ? e.target.value : x)))} disabled={!!editingPublished} />
                  {f.pollOptions.length > 2 && !editingPublished && <button className="icon-btn" onClick={() => set('pollOptions', f.pollOptions.filter((_, j) => j !== i))} aria-label="Remove option"><Icon name="x" size={18} /></button>}
                </div>
              ))}
              {!editingPublished && (
                <div className="row between">
                  {f.pollOptions.length < 6 ? <button className="btn btn-soft btn-sm" onClick={() => set('pollOptions', [...f.pollOptions, ''])}><Icon name="plus" size={16} /> Add option</button> : <span />}
                  <label className="row gap-8 small">Ends in
                    <select className="select" style={{ width: 'auto', padding: '6px 10px' }} value={f.pollHours} onChange={(e) => set('pollHours', e.target.value)}>
                      {[[1, '1 hour'], [6, '6 hours'], [24, '1 day'], [72, '3 days'], [168, '1 week']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </label>
                </div>
              )}
            </div>
          )}

          {(f.images.length > 0 || uploading > 0) && (
            <div className="img-thumbs">
              {f.images.map((img) => (
                <motion.div key={img.url} className="img-thumb" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                  <img src={mediaUrl(img.url)} alt="" />
                  <button onClick={() => set('images', f.images.filter((x) => x.url !== img.url))} aria-label="Remove image"><Icon name="x" size={14} /></button>
                </motion.div>
              ))}
              {Array.from({ length: uploading }).map((_, i) => <div key={i} className="img-thumb" style={{ display: 'grid', placeItems: 'center' }}><Spinner /></div>)}
            </div>
          )}

          <div className="composer-tools">
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
            <button className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()} disabled={f.images.length >= 4}><Icon name="image" size={18} /> Photo</button>
            {!existing && <button className="btn btn-ghost btn-sm" onClick={() => chooseType('poll')}><Icon name="poll" size={18} /> Poll</button>}
            <span className="grow" />
            <span className={`charcount ${f.body.length > bodyMax - 100 ? 'over' : ''}`}>{f.body.length}/{bodyMax}</span>
          </div>
          <p className="tiny muted mt-8">Photos are checked and stripped of location data. Don’t post photos of other people without their permission.</p>
        </section>

        <section className="card card-pad stack gap-12">
          <div className="label">What’s this post for? <span className="muted">(required)</span></div>
          <div className="type-grid">
            {PURPOSES.map((p) => (
              <button key={p.key} className={`type-btn ${f.purpose === p.key ? 'active' : ''}`} onClick={() => set('purpose', p.key)} aria-pressed={f.purpose === p.key}>
                <span className="em">{p.emoji}</span><b>{p.label}</b><span className="tiny muted">{p.hint}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="card card-pad stack gap-12">
          <div className="field">
            <label htmlFor="tags">Hashtags <span className="muted">(optional, up to 6)</span></label>
            <div className="tag-input">
              {f.tags.map((t) => <span key={t} className="tag-chip">#{t}<button onClick={() => set('tags', f.tags.filter((x) => x !== t))} aria-label={`Remove ${t}`}><Icon name="x" size={12} /></button></span>)}
              <input id="tags" value={tagDraft} placeholder={f.tags.length ? '' : 'exams, crush, wins…'} onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => { if (['Enter', ',', ' '].includes(e.key)) { e.preventDefault(); addTag(tagDraft); } if (e.key === 'Backspace' && !tagDraft && f.tags.length) set('tags', f.tags.slice(0, -1)); }}
                onBlur={() => tagDraft && addTag(tagDraft)} disabled={f.tags.length >= 6} />
            </div>
            {selectedCat?.filters?.length > 0 && (
              <div className="row gap-6 wrap mt-4"><span className="tiny muted">Popular in {selectedCat.name}:</span>{selectedCat.filters.filter((t) => !f.tags.includes(t)).map((t) => <button key={t} className="chip sm" onClick={() => addTag(t)}>+ #{t}</button>)}</div>
            )}
            <span className="tiny muted">Hashtags help people search and filter. Press Enter or space after each one.</span>
          </div>
          {existing?.community ? (
            <div className="row gap-8 small"><span className="muted">Shared to</span><span className="space-tag" style={{ '--c': existing.community.color }}>{existing.community.emoji} {existing.community.name}</span></div>
          ) : comms.length > 0 && !existing && (
            <div className="stack gap-6">
              <div className="label">Also share to a community <span className="muted">(optional)</span></div>
              <div className="chips" style={{ flexWrap: 'wrap' }}>
                {comms.map((c) => <button key={c.slug} type="button" className={`chip ${f.communitySlug === c.slug ? 'active' : ''}`} onClick={() => set('communitySlug', f.communitySlug === c.slug ? '' : c.slug)}>{c.emoji} {c.name}</button>)}
              </div>
            </div>
          )}
        </section>

        {!editingPublished && (
          <label className={`anon-toggle ${f.anon ? 'on' : ''}`}>
            <span style={{ fontSize: 26 }}>👻</span>
            <span className="grow"><b className="small">Post anonymously</b><br /><span className="tiny muted">Others see a random name like “Cosmic Otter”, never your profile. It won’t appear on your profile. Our safety team can still act on rule-breaking posts.</span></span>
            <Switch checked={f.anon} onChange={(v) => set('anon', v)} label="Post anonymously" />
          </label>
        )}

        <div className="row gap-10" style={{ position: 'sticky', bottom: 'calc(var(--bottombar-h) + 12px)', zIndex: 5 }}>
          {(!existing || isDraft) && <button className="btn btn-outline btn-lg" onClick={() => submit(true)} disabled={busy || uploading > 0}>Save draft</button>}
          <button className="btn btn-primary btn-lg grow" onClick={() => submit(false)} disabled={busy || uploading > 0}>{busy ? 'Posting…' : editingPublished ? 'Save changes' : selectedCat ? `Post to ${selectedCat.name}` : 'Post'}</button>
        </div>
        <p className="tiny muted" style={{ textAlign: 'center' }}>By posting you agree to the <Link to="/guidelines" className="bold">Community Guidelines</Link>. No contact info, no naming real people to gossip, no unmasking anonymous posters.</p>
      </div>

      <Modal open={!!support} onClose={() => navigate(`/p/${support.postId}`, { replace: true })} title="We’re here for you">
        {support && <CrisisCard resources={support.resources} />}
        <p className="small muted mt-12">Your post is live. Our team gets a quiet heads-up when someone might be struggling, so a real person may check in on the post. You’re not in trouble.</p>
        <button className="btn btn-primary btn-block mt-16" onClick={() => navigate(`/p/${support.postId}`, { replace: true })}>See my post</button>
      </Modal>
    </main>
  );
}
