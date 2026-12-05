import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from './Icon';
import { Avatar } from './ui';
import { api, qs } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function SearchBox({ initial = '', autoFocus, onSubmit, placeholder = 'Search posts, people, communities, #tags' }) {
  const [q, setQ] = useState(initial);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ recent: [], trending: [], suggestions: [] });
  const [active, setActive] = useState(-1);
  const navigate = useNavigate();
  const { user } = useAuth();
  const box = useRef(null);
  useEffect(() => setQ(initial), [initial]);

  useEffect(() => {
    if (!open) return undefined;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      api.get(`/search/suggest${qs({ q: q.trim() })}`, { signal: ctrl.signal }).then((d) => setData((prev) => ({ ...prev, ...d }))).catch(() => {});
    }, 140);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, open]);
  useEffect(() => {
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const go = (term) => {
    const t = term.trim();
    if (!t) return;
    setOpen(false);
    if (onSubmit) onSubmit(t);
    else navigate(`/search?q=${encodeURIComponent(t)}`);
  };
  const items = q.trim() ? data.suggestions : [
    ...(data.recent || []).map((r) => ({ kind: 'recent', label: r })),
    ...(data.trending || []).map((t) => ({ kind: 'tag', label: `#${t}`, to: `/tags/${t}` })),
  ];
  const pick = (it) => { setOpen(false); if (it.to) navigate(it.to); else go(it.label); };
  const clearRecent = async () => { await api.del('/search/recent').catch(() => {}); setData((d) => ({ ...d, recent: [] })); };

  return (
    <div className="hero-search" ref={box}>
      <form onSubmit={(e) => { e.preventDefault(); if (active >= 0 && items[active]) pick(items[active]); else go(q); }} role="search">
        <Icon name="search" size={19} />
        <input className="input" value={q} autoFocus={autoFocus} placeholder={placeholder} aria-label="Search TIMU" onFocus={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(-1); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
            if (e.key === 'Escape') setOpen(false);
          }} />
      </form>
      {open && items.length > 0 && (
        <div className="suggest" role="listbox">
          {!q.trim() && data.recent?.length > 0 && user && <div className="row between" style={{ padding: '6px 10px' }}><span className="eyebrow">Recent</span><button className="tiny bold muted" onClick={clearRecent}>Clear</button></div>}
          {items.map((it, i) => (
            <button key={`${it.kind}-${it.label}-${i}`} className={`suggest-item ${i === active ? 'active' : ''}`} onClick={() => pick(it)} role="option" aria-selected={i === active}>
              {it.kind === 'person' ? <Avatar user={{ avatarEmoji: it.emoji, avatarColor: it.color, avatarUrl: it.avatarUrl }} size={32} />
                : <span className="ic">{it.kind === 'recent' ? <Icon name="clock" size={16} /> : it.kind === 'tag' ? <Icon name="hash" size={16} /> : it.emoji || '🔎'}</span>}
              <span className="grow truncate"><b style={{ fontWeight: 600 }}>{it.label}</b>{it.sub && <span className="muted small"> {it.sub}</span>}</span>
              <span className="tiny muted">{{ category: 'Category', community: 'Community', person: 'Person', tag: 'Tag', recent: '' }[it.kind]}</span>
            </button>
          ))}
          {q.trim() && <button className="suggest-item" onClick={() => go(q)}><span className="ic"><Icon name="search" size={16} /></span><span>Search for “<b>{q.trim()}</b>”</span></button>}
        </div>
      )}
    </div>
  );
}
