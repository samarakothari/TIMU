import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icon';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { linkTo, rememberInvite, whatsapp } from '../lib/site';

/** /join/:username — an invite link. Remembers who sent it, then shows the front page. */
export function Join() {
  const { username } = useParams();
  rememberInvite(username);
  return <Navigate to="/" replace />;
}

const GOALS = [[1, '🎟️', 'Plus One'], [5, '🪩', 'Party Starter']];

export default function Invite() {
  const { user } = useAuth();
  const { toast, error } = useToast();
  const navigate = useNavigate();
  const [joined, setJoined] = useState(null);
  useEffect(() => { api.get('/me/invites').then((d) => setJoined(d.joined)).catch(() => {}); }, []);
  const url = linkTo(`/join/${user.username}`);
  const text = 'I’m on TIMU, where people confess the dumb thing they did today. Come and make me feel better about mine:';
  const copy = async () => { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { error('Couldn’t copy the link.'); } };
  const native = async () => { try { await navigator.share({ title: 'TIMU', text, url }); } catch { /* cancelled */ } };
  return (
    <main className="main-col">
      <div className="row gap-8 pad-x mb-12" style={{ paddingTop: 8 }}>
        <button className="icon-btn" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} aria-label="Back"><Icon name="left" /></button>
        <h1 className="h-sec">Invite friends</h1>
      </div>
      <div className="pad-x stack gap-16">
        <section className="invite-hero">
          <span className="em" aria-hidden="true">🫂</span>
          <h2>TIMU is funnier when you know the person</h2>
          <p>Send your link to the friend who tripped up the stairs. Yes, up.</p>
          <div className="invite-link"><span className="truncate">{url.replace(/^https?:\/\//, '')}</span><button type="button" className="btn btn-sm" onClick={copy}><Icon name="link" size={15} /> Copy</button></div>
          <div className="row gap-8 wrap center">
            <a className="btn btn-lg wa-btn" href={whatsapp(`${text} ${url}`)} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
            {!!navigator.share && <button type="button" className="btn btn-lg" onClick={native}><Icon name="share" size={17} /> Other apps</button>}
          </div>
        </section>
        <section className="card pad">
          <b>{joined == null ? 'Friends who joined' : joined === 0 ? 'Nobody has joined from your link yet' : `${joined} ${joined === 1 ? 'friend has' : 'friends have'} joined from your link`}</b>
          <p className="small muted mt-4">Only you can see this. We don’t say who joined, so ask them.</p>
          <div className="invite-goals">
            {GOALS.map(([n, em, name]) => <div key={n} className={joined >= n ? 'got' : ''}><span aria-hidden="true">{em}</span><b>{name}</b><small>{joined >= n ? 'Earned' : `${n} ${n === 1 ? 'friend' : 'friends'}`}</small></div>)}
          </div>
        </section>
        <p className="tiny muted" style={{ textAlign: 'center' }}>TIMU is for ages 13 to 22. Only invite people you know.</p>
      </div>
    </main>
  );
}
