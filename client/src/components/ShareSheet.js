import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Icon from './Icon';
import { Avatar, CrisisCard, Modal, Spinner } from './ui';
import { AnswerCard, TimuCard } from './SharedCard';
import { api, qs } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { linkTo, whatsapp } from '../lib/site';
import { answerPicture, postPicture, takePicture } from '../lib/storyPicture';

const ShareCtx = createContext(null);
export const useShare = () => useContext(ShareCtx);

/** Holds the one "send to a friend" window. Open it with share({ post }), share({ answer }) or share({ take }). */
export function ShareProvider({ children }) {
  const [item, setItem] = useState(null);
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const share = useCallback((x) => { setItem(x); setOpen(true); }, []);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => { setOpen(false); }, [pathname]);
  return (
    <ShareCtx.Provider value={share}>
      {children}
      <Modal open={open} onClose={close} title={item?.take ? 'Send this hot take' : item?.answer ? 'Send this advice' : 'Send this TIMU'}>
        {item && (item.take ? <TakeBody take={item.take} /> : <ShareBody item={item} onClose={close} />)}
      </Modal>
    </ShareCtx.Provider>
  );
}

/** People for a query. An empty query gives the people you already know. */
export function usePeople(q, enabled = true) {
  const [people, setPeople] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return undefined;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      api.get(`/chats/people${qs({ q: q.trim() })}`, { signal: ctrl.signal })
        .then((d) => { setPeople(d.people); setFailed(false); })
        .catch((e) => { if (e.name !== 'AbortError') { setPeople([]); setFailed(true); } });
    }, q ? 180 : 0);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, enabled]);
  return { people, failed };
}

export function PersonLine({ person, right, onClick, ...rest }) {
  return (
    <button type="button" className="pick-row" onClick={onClick} {...rest}>
      <Avatar user={person} size={42} />
      <span className="grow" style={{ minWidth: 0 }}>
        <b className="truncate">{person.displayName}</b>
        <span className="small muted truncate">@{person.username}{person.known ? ' · you know them' : ''}</span>
      </span>
      {right}
    </button>
  );
}

/** The finished picture, ready for a story or a group chat. */
function Picture({ blob, url, onBack, onShared }) {
  const { toast, error } = useToast();
  const [src, setSrc] = useState(null);
  useEffect(() => { const u = URL.createObjectURL(blob); setSrc(u); return () => URL.revokeObjectURL(u); }, [blob]);
  const file = useMemo(() => new File([blob], 'timu.png', { type: 'image/png' }), [blob]);
  const canShare = !!navigator.canShare?.({ files: [file] });
  const send = async () => {
    try { await navigator.share({ files: [file], text: url }); onShared(); } catch (e) { if (e.name !== 'AbortError') error('Couldn’t open sharing. Save the picture instead.'); }
  };
  return (
    <div className="story-pic">
      {src && <img src={src} alt="Ready to share, with the TIMU written on a pink and purple card" />}
      <p className="tiny muted">No usernames on it. Safe for your story.</p>
      <div className="row gap-8 center wrap">
        {onBack && <button type="button" className="btn btn-ghost" onClick={onBack}>Back</button>}
        {src && <a className={`btn ${canShare ? 'btn-soft' : 'btn-primary'}`} href={src} download="timu.png" onClick={() => { toast('Picture saved'); onShared(); }}><Icon name="download" size={17} /> Save</a>}
        {canShare && <button type="button" className="btn btn-primary" onClick={send}><Icon name="share" size={17} /> Share</button>}
      </div>
    </div>
  );
}

/** Hot takes aren't posts, so they go out as a picture or a link instead of a chat card. */
function TakeBody({ take }) {
  const { toast, error } = useToast();
  const [blob, setBlob] = useState(null);
  const url = linkTo('/');
  useEffect(() => { takePicture(take).then(setBlob).catch(error); }, [take]); // eslint-disable-line react-hooks/exhaustive-deps
  const copy = async () => { try { await navigator.clipboard.writeText(`${take.text} ${url}`); toast('Copied'); } catch { error('Couldn’t copy it.'); } };
  if (!blob) return <div className="row center" style={{ padding: 40 }}><Spinner /></div>;
  return (
    <>
      <Picture blob={blob} url={url} onShared={() => {}} />
      <div className="share-alt mt-12">
        <a className="btn btn-ghost btn-sm" href={whatsapp(`🌶️ “${take.text}” Agree, or nope? ${url}`)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
        <button type="button" className="btn btn-ghost btn-sm" onClick={copy}><Icon name="link" size={16} /> Copy</button>
      </div>
    </>
  );
}

function ShareBody({ item, onClose }) {
  const { user } = useAuth();
  const { toast, error } = useToast();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [chats, setChats] = useState(null);
  const [picked, setPicked] = useState([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [support, setSupport] = useState(null);
  const { people, failed } = usePeople(q, !!user);
  useEffect(() => { if (user) api.get('/chats').then((d) => setChats(d.chats.filter((c) => c.canSend && !c.other.deleted))).catch(() => setChats([])); }, [user]);

  const postId = item.post?.id || item.answer?.postId;
  const url = linkTo(`/p/${postId}`);
  const [picture, setPicture] = useState(null);
  const count = () => api.post(`/posts/${postId}/share`).catch(() => {});
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast('Link copied'); count(); } catch { error('Couldn’t copy the link.'); }
  };
  const native = async () => {
    try { await navigator.share({ title: item.post?.title || item.answer?.title || 'TIMU', url }); count(); } catch { /* cancelled */ }
  };
  const makePicture = async () => {
    setBusy(true);
    try { setPicture({ blob: await (item.answer ? answerPicture(item.answer) : postPicture(item.post)), url }); } catch (e) { error(e); } finally { setBusy(false); }
  };
  const list = useMemo(() => {
    const recent = q.trim() ? [] : (chats || []).map((c) => c.other);
    const seen = new Set();
    return [...recent, ...(people || [])].filter((p) => !seen.has(p.username) && seen.add(p.username));
  }, [q, chats, people]);
  const isPicked = (p) => picked.some((x) => x.username === p.username);
  const toggle = (p) => {
    if (isPicked(p)) setPicked((l) => l.filter((x) => x.username !== p.username));
    else if (picked.length >= 10) error('Ten people at a time. Save some chaos for later.');
    else setPicked((l) => [...l, p]);
  };

  const send = async () => {
    setBusy(true);
    try {
      const r = await api.post('/chats/share', { ...(item.answer ? { answerId: item.answer.id } : { postId: item.post.id }), usernames: picked.map((p) => p.username), note: note.trim() });
      const failedOnes = r.results.filter((x) => !x.ok);
      const ok = r.results.filter((x) => x.ok);
      const opts = ok.length === 1 ? { action: { label: 'Open chat', onClick: () => navigate(`/chats/${ok[0].chatId}`) } } : {};
      toast(ok.length === 1 ? `Sent to @${ok[0].username}` : `Sent to ${ok.length} people`, opts);
      if (failedOnes.length) {
        error(`Couldn’t send to ${failedOnes.map((x) => `@${x.username}`).join(', ')}: ${failedOnes[0].error}`);
        setPicked((l) => l.filter((p) => failedOnes.some((x) => x.username.toLowerCase() === p.username.toLowerCase())));
      }
      if (r.support) setSupport(r.support);
      else if (!failedOnes.length) onClose();
    } catch (e) { error(e); } finally { setBusy(false); }
  };

  if (picture) return <Picture {...picture} onBack={() => setPicture(null)} onShared={count} />;
  if (support) return <><CrisisCard resources={support} /><button className="btn btn-primary btn-block mt-16" onClick={onClose}>Done</button></>;
  return (
    <div className="share">
      {item.answer ? <AnswerCard answer={item.answer} preview /> : <TimuCard post={item.post} preview />}
      {user ? (
        <>
          <label className="search-field">
            <Icon name="search" size={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a username" aria-label="Search people by username" autoCapitalize="none" autoCorrect="off" spellCheck="false" />
          </label>
          {picked.length > 0 && (
            <div className="picked">
              <AnimatePresence initial={false}>
                {picked.map((p) => (
                  <motion.button layout key={p.username} type="button" className="picked-chip" onClick={() => toggle(p)} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} aria-label={`Remove ${p.username}`}>
                    @{p.username} <Icon name="x" size={13} />
                  </motion.button>
                ))}
              </AnimatePresence>
            </div>
          )}
          <div className="pick-list" role="group" aria-label="People">
            {!people || (!q && !chats) ? <div className="row center" style={{ padding: 24 }}><Spinner /></div>
              : list.length ? list.map((p) => (
                <PersonLine key={p.username} person={p} onClick={() => toggle(p)} aria-pressed={isPicked(p)} right={<span className={`tick ${isPicked(p) ? 'on' : ''}`}>{isPicked(p) && <Icon name="check" size={14} stroke={3} />}</span>} />
              )) : (
                <p className="pick-empty">{failed ? 'Search tripped over something. Try again in a second.' : q.trim() ? <>No “{q.trim()}” here. Some people hide from search, so try their <b>whole</b> username.</> : <>Your friends will live here. For now, search somebody’s username above.</>}</p>
              )}
          </div>
          <div className="share-foot">
            <input className="input" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Add a message (“this is so you”)" aria-label="Add a message" />
            <button className="btn btn-primary btn-lg" disabled={!picked.length || busy} onClick={send}>{busy ? 'Sending…' : picked.length > 1 ? `Send to ${picked.length}` : 'Send'} <Icon name="send" size={17} /></button>
          </div>
        </>
      ) : (
        <div className="notice info"><span>👋</span><span><button className="bold" onClick={() => { onClose(); navigate('/login'); }}>Log in</button> to send this straight to a friend’s chat.</span></div>
      )}
      <div className="share-alt">
        {!item.post?.contentWarning && <button className="btn btn-soft btn-sm" onClick={makePicture} disabled={busy}><Icon name="image" size={16} /> Story picture</button>}
        <a className="btn btn-ghost btn-sm" href={whatsapp(`${item.answer ? 'This advice 😭' : 'This is so you 😭'} ${url}`)} target="_blank" rel="noopener noreferrer" onClick={count}>WhatsApp</a>
        <button className="btn btn-ghost btn-sm" onClick={copy}><Icon name="link" size={16} /> Copy link</button>
        {!!navigator.share && <button className="btn btn-ghost btn-sm" onClick={native}><Icon name="share" size={16} /> Other apps</button>}
      </div>
    </div>
  );
}
