import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Wordmark } from '../components/AppShell';
import Icon from '../components/Icon';

const floatCards = [
  { who: 'Sleepy Otter', em: '🦦', c: '#a855f7', cat: '🌧️ Vent Space', text: 'Does anyone else overthink every text they send? I rewrote “ok” four times today.', r: '🫶 214 · 💡 31' },
  { who: 'aarav.codes', em: '🚀', c: '#14b8a6', cat: '🌻 Life Lately', text: 'Finally shipped my first app for the school fest!! 12 people used it. TWELVE.', r: '🤗 98 · 😂 12' },
  { who: 'Cosmic Fox', em: '🦊', c: '#f97316', cat: '⚖️ Am I wrong?', text: 'I skipped my best friend’s party to study. Now the group chat is weird. Was I wrong?', r: '💬 63 replies' },
];

export default function Landing() {
  return (
    <div className="landing">
      <section className="landing-hero">
        <div className="blob" style={{ width: 380, height: 380, background: '#fb7185', top: -120, left: -120 }} />
        <div className="blob" style={{ width: 320, height: 320, background: '#6366f1', bottom: -80, right: -60, opacity: 0.25 }} />
        <div className="row between">
          <Wordmark />
          <div className="row gap-8"><Link to="/login" className="btn btn-ghost">Log in</Link><Link to="/signup" className="btn btn-dark">Join TIMU</Link></div>
        </div>
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}>
          <div className="eyebrow">For ages 13–22</div>
          <h1 className="mt-12">Your life.<br />Your stories.<br /><span className="grad-text">Your people.</span></h1>
          <p className="lead">Share the wins, the chaos and the “today I messed up” moments. Ask for advice, vent safely, laugh at memes and find communities that get you — anonymously or as yourself.</p>
          <div className="row gap-12 mt-24 wrap">
            <Link to="/signup" className="btn btn-primary btn-lg">Create your account <Icon name="right" size={18} /></Link>
            <Link to="/explore" className="btn btn-outline btn-lg">Look around first</Link>
          </div>
        </motion.div>
        <div className="feature-row">
          <span><Icon name="ghost" size={18} /> Post anonymously</span>
          <span><Icon name="shield" size={18} /> Moderated & safe</span>
          <span><Icon name="lock" size={18} /> No DMs from strangers</span>
          <span><Icon name="users" size={18} /> Real communities</span>
        </div>
      </section>
      <section className="landing-art" aria-hidden="true">
        <div className="floaty">
          {floatCards.map((c, i) => (
            <motion.div key={c.who} className="float-card" initial={{ opacity: 0, y: 40, rotate: i % 2 ? 2 : -2 }} animate={{ opacity: 1, y: [0, -6, 0], rotate: i % 2 ? 1.5 : -1.5 }}
              transition={{ opacity: { delay: 0.2 + i * 0.15 }, y: { duration: 5 + i, repeat: Infinity, ease: 'easeInOut', delay: i * 0.4 }, rotate: { delay: 0.2 + i * 0.15 } }}
              style={{ marginLeft: i === 1 ? 36 : 0, marginRight: i === 1 ? -12 : 24 }}>
              <div className="row gap-10">
                <span className="avatar anon" style={{ width: 34, height: 34, fontSize: 17, background: c.c }}>{c.em}</span>
                <div><b style={{ fontSize: 14 }}>{c.who}</b><div className="tiny" style={{ color: '#7d7186' }}>{c.cat}</div></div>
              </div>
              <p style={{ fontSize: 14, marginTop: 8, lineHeight: 1.5 }}>{c.text}</p>
              <div className="tiny bold mt-8" style={{ color: '#7d7186' }}>{c.r}</div>
            </motion.div>
          ))}
          <p className="tiny" style={{ color: 'rgba(255,255,255,.8)', textAlign: 'center' }}>Illustrative examples</p>
        </div>
      </section>
    </div>
  );
}
