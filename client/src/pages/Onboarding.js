import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Wordmark } from '../components/AppShell';
import Icon from '../components/Icon';
import { Avatar } from '../components/ui';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const EMOJIS = ['✨', '🌸', '🌙', '🔥', '🌈', '🎧', '🍓', '🦋', '⚡', '🌊', '🍀', '🎨', '🐸', '🎮', '📚', '🏀', '🧋', '🪐'];
const COLORS = ['#fb7185', '#f472b6', '#d946ef', '#a855f7', '#6366f1', '#3b82f6', '#0ea5e9', '#14b8a6', '#22c55e', '#f59e0b', '#f97316', '#ef4444'];

export default function Onboarding() {
  const { user, setUser } = useAuth();
  const { error } = useToast();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [cats, setCats] = useState([]);
  const [comms, setComms] = useState([]);
  const [pickedCats, setPickedCats] = useState([]);
  const [pickedComms, setPickedComms] = useState([]);
  const [look, setLook] = useState({ avatarEmoji: user?.avatarEmoji, avatarColor: user?.avatarColor, bio: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/categories').then((d) => setCats(d.categories)).catch(() => {});
    api.get('/communities').then((d) => setComms(d.items)).catch(() => {});
  }, []);
  const toggle = (list, set, v) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const finish = async () => {
    setBusy(true);
    try {
      await api.patch('/me/profile', { avatarEmoji: look.avatarEmoji, avatarColor: look.avatarColor, ...(look.bio ? { bio: look.bio } : {}) });
      const r = await api.post('/me/onboarding', { categories: pickedCats, communities: pickedComms, interests: [] });
      setUser(r.user);
      navigate('/', { replace: true });
    } catch (e) { error(e); } finally { setBusy(false); }
  };

  const steps = [
    {
      title: 'What do you want to see?', sub: 'Follow a few spaces to shape your For You feed. You can change this anytime.',
      body: (
        <div className="grid-2">
          {cats.map((c) => (
            <button key={c.slug} className={`option ${pickedCats.includes(c.slug) ? 'active' : ''}`} onClick={() => toggle(pickedCats, setPickedCats, c.slug)}>
              <span className="em">{c.emoji}</span><span className="grow"><b>{c.name}</b><span className="clamp-2">{c.description}</span></span>
              {pickedCats.includes(c.slug) && <Icon name="check" size={18} style={{ color: 'var(--fuchsia)' }} />}
            </button>
          ))}
        </div>
      ),
      ok: pickedCats.length > 0,
    },
    {
      title: 'Find your people', sub: 'Join communities around things you love. Each has its own feed and group chat.',
      body: (
        <div className="grid-2">
          {comms.map((c) => (
            <button key={c.slug} className={`option ${pickedComms.includes(c.slug) ? 'active' : ''}`} onClick={() => toggle(pickedComms, setPickedComms, c.slug)}>
              <span className="comm-icon" style={{ '--c': c.color, width: 42, height: 42, fontSize: 22, borderRadius: 12 }}>{c.emoji}</span>
              <span className="grow"><b>{c.name}</b><span className="clamp-2">{c.description}</span></span>
              {pickedComms.includes(c.slug) && <Icon name="check" size={18} style={{ color: 'var(--fuchsia)' }} />}
            </button>
          ))}
        </div>
      ),
      ok: true,
    },
    {
      title: 'Make it yours', sub: 'Pick a look for your profile. You can upload a photo later.',
      body: (
        <div className="stack gap-16">
          <div className="row gap-16"><Avatar user={{ ...user, ...look, avatarUrl: null }} size={76} ring /><div><b>{user?.displayName}</b><div className="muted small">@{user?.username}</div></div></div>
          <div><div className="label mb-8">Emoji</div><div className="row wrap gap-6">{EMOJIS.map((e) => <button key={e} className={`chip ${look.avatarEmoji === e ? 'active' : ''}`} style={{ fontSize: 18 }} onClick={() => setLook((l) => ({ ...l, avatarEmoji: e }))}>{e}</button>)}</div></div>
          <div><div className="label mb-8">Colour</div><div className="row wrap gap-8">{COLORS.map((c) => <button key={c} aria-label={c} onClick={() => setLook((l) => ({ ...l, avatarColor: c }))} style={{ width: 32, height: 32, borderRadius: '50%', background: c, boxShadow: look.avatarColor === c ? `0 0 0 3px var(--bg), 0 0 0 5px ${c}` : 'none' }} />)}</div></div>
          <div className="field"><label htmlFor="bio">Short bio (optional)</label><input id="bio" className="input" maxLength={200} value={look.bio} onChange={(e) => setLook((l) => ({ ...l, bio: e.target.value }))} placeholder="Books, badminton and bad puns" /></div>
          <div className="notice info"><Icon name="shield" size={18} /><div><b>Your safety settings</b><br />{user?.isMinor
            ? 'Because you’re under 18, your profile starts private, you’re hidden from suggestions, and only people you follow can mention you. Change this anytime in Settings.'
            : 'Your profile is public. You can go private, hide from suggestions or limit mentions in Settings.'} Nobody can send you private messages on TIMU.</div></div>
        </div>
      ),
      ok: true,
    },
  ];
  const s = steps[step];
  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: '28px 16px 60px' }}>
      <div className="row between"><Wordmark /><span className="small muted">Step {step + 1} of {steps.length}</span></div>
      <div className="hbar mt-16"><motion.div animate={{ width: `${((step + 1) / steps.length) * 100}%` }} /></div>
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }}>
          <h1 className="h-page mt-24">{s.title}</h1>
          <p className="muted mt-4 mb-16">{s.sub}</p>
          {s.body}
        </motion.div>
      </AnimatePresence>
      <div className="row between mt-24">
        {step > 0 ? <button className="btn btn-ghost" onClick={() => setStep(step - 1)}>Back</button> : <button className="btn btn-ghost" onClick={finish}>Skip for now</button>}
        {step < steps.length - 1
          ? <button className="btn btn-primary btn-lg" disabled={!s.ok} onClick={() => setStep(step + 1)}>Continue <Icon name="right" size={18} /></button>
          : <button className="btn btn-primary btn-lg" disabled={busy} onClick={finish}>{busy ? 'Setting up…' : 'Start exploring'}</button>}
      </div>
    </div>
  );
}
