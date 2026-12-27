import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSocket } from '../api/socket';
import { api } from '../api/client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const RealtimeContext = createContext(null);
const NOTIF_COPY = {
  follow: 'started following you', follow_request: 'wants to follow you', follow_accept: 'accepted your follow request',
  reaction: 'reacted to your post', comment_reaction: 'reacted to your comment', comment: 'commented on your post', reply: 'replied to you',
  mention: 'mentioned you',
};

export function RealtimeProvider({ children }) {
  const { user, counts } = useAuth();
  const { toast } = useToast();
  const [unread, setUnread] = useState(0);
  const [inboxUnread, setInboxUnread] = useState(0);
  const [chatUnread, setChatUnread] = useState(0);
  const [connected, setConnected] = useState(false);
  const activeChat = useRef(null);
  const setActiveChat = useCallback((id) => { activeChat.current = id; }, []);
  const go = useRef(null);
  go.current = useNavigate();

  useEffect(() => { setUnread(counts?.notifications || 0); }, [counts]);

  const refreshInbox = useCallback(() => {
    if (!user) return;
    api.get('/inbox/unread').then((d) => setInboxUnread(d.unread)).catch(() => {});
    api.get('/chats/unread').then((d) => setChatUnread(d.unread)).catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user) { setUnread(0); setInboxUnread(0); setChatUnread(0); return undefined; }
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
    const onDm = ({ message, chat, toast: wanted }) => {
      // No pop-up when the chat, or the list showing it, is already on screen.
      if (message.mine || !wanted || activeChat.current === message.conversationId || window.location.pathname === '/chats') return;
      const what = message.body || (message.kind === 'post' ? 'sent you a TIMU' : 'sent you some advice');
      toast(chat.state === 'request_in' ? `${chat.other.displayName} wants to chat` : `${chat.other.displayName}: ${what.slice(0, 80)}`, { action: { label: 'Open', onClick: () => go.current(`/chats/${chat.id}`) } });
    };
    const onDmUnread = (n) => setChatUnread(n);
    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('notification:count', onCount);
    s.on('notification:new', onNew);
    s.on('inbox:system', onSystem);
    s.on('dm:message', onDm);
    s.on('dm:unread', onDmUnread);
    if (!s.connected) s.connect();
    const poll = setInterval(refreshInbox, 60000);
    return () => {
      s.off('connect', onConnect); s.off('disconnect', onDisconnect); s.off('notification:count', onCount);
      s.off('notification:new', onNew); s.off('inbox:system', onSystem); s.off('dm:message', onDm); s.off('dm:unread', onDmUnread);
      clearInterval(poll);
    };
  }, [user, toast, refreshInbox]);

  const value = useMemo(() => ({ unread, setUnread, inboxUnread, setInboxUnread, chatUnread, setActiveChat, refreshInbox, connected }), [unread, inboxUnread, chatUnread, setActiveChat, refreshInbox, connected]);
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}
export const useRealtime = () => useContext(RealtimeContext);
