import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getSocket } from '../api/socket';
import { api } from '../api/client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const RealtimeContext = createContext(null);
const NOTIF_COPY = {
  follow: 'started following you', follow_request: 'wants to follow you', follow_accept: 'accepted your follow request',
  reaction: 'reacted to your post', comment_reaction: 'reacted to your comment', comment: 'commented on your post', reply: 'replied to you',
  mention: 'mentioned you', chat_mention: 'mentioned you in a chat', community_post: 'posted in your community', community_join: 'joined your community',
};

export function RealtimeProvider({ children }) {
  const { user, counts } = useAuth();
  const { toast } = useToast();
  const [unread, setUnread] = useState(0);
  const [inboxUnread, setInboxUnread] = useState(0);
  const [connected, setConnected] = useState(false);

  useEffect(() => { setUnread(counts?.notifications || 0); }, [counts]);

  const refreshInbox = useCallback(() => {
    if (!user) return;
    api.get('/inbox/unread').then((d) => setInboxUnread(d.unread)).catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user) { setUnread(0); setInboxUnread(0); return undefined; }
    refreshInbox();
    const s = getSocket();
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onCount = (n) => setUnread(n);
    const onNew = (n) => {
      const who = n.actor?.displayName || 'Someone';
      const copy = NOTIF_COPY[n.type];
      if (copy && !window.location.pathname.startsWith('/notifications')) toast(`${who} ${copy}`);
      if (n.type === 'badge') toast(`${n.data?.emoji || '🏅'} New badge: ${n.data?.name}`);
    };
    const onSystem = () => { refreshInbox(); };
    const onChat = () => { if (!window.location.pathname.includes('/chat')) refreshInbox(); };
    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('notification:count', onCount);
    s.on('notification:new', onNew);
    s.on('inbox:system', onSystem);
    s.on('chat:message', onChat);
    if (!s.connected) s.connect();
    const poll = setInterval(refreshInbox, 60000);
    return () => {
      s.off('connect', onConnect); s.off('disconnect', onDisconnect); s.off('notification:count', onCount);
      s.off('notification:new', onNew); s.off('inbox:system', onSystem); s.off('chat:message', onChat);
      clearInterval(poll);
    };
  }, [user, toast, refreshInbox]);

  const value = useMemo(() => ({ unread, setUnread, inboxUnread, setInboxUnread, refreshInbox, connected }), [unread, inboxUnread, refreshInbox, connected]);
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}
export const useRealtime = () => useContext(RealtimeContext);
