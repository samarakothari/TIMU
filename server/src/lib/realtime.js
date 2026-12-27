import { Server } from 'socket.io';
import { parseCookie } from 'cookie';
import { config } from '../config.js';
import { SESSION_COOKIE, userFromToken } from './auth.js';
import { one } from '../db/index.js';

let io = null;

export function initRealtime(httpServer) {
  io = new Server(httpServer, {
    path: '/socket.io',
    cors: { origin: config.clientOrigins, credentials: true },
    serveClient: false,
  });
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookie(socket.handshake.headers.cookie || '');
      const user = await userFromToken(cookies[SESSION_COOKIE]);
      socket.data.user = user || null;
      next();
    } catch (e) { next(e); }
  });
  io.on('connection', (socket) => {
    const user = socket.data.user;
    if (user) socket.join(`user:${user.id}`);
    // Live comment updates on an open post (public data only).
    socket.on('post:watch', (postId) => { if (typeof postId === 'string' && postId.length < 64) socket.join(`post:${postId}`); });
    socket.on('post:unwatch', (postId) => { if (typeof postId === 'string') socket.leave(`post:${postId}`); });
    // "Typing…" is relayed only between the two members of an accepted chat.
    let lastTyping = 0;
    socket.on('dm:typing', async (conversationId) => {
      if (!user || typeof conversationId !== 'string' || conversationId.length !== 36 || Date.now() - lastTyping < 1500) return;
      lastTyping = Date.now();
      try {
        const c = await one(`SELECT user_a, user_b FROM conversations c WHERE id=$1 AND status='active' AND $2 IN (user_a, user_b)
          AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.scope='full' AND ((b.blocker_id=c.user_a AND b.blocked_id=c.user_b) OR (b.blocker_id=c.user_b AND b.blocked_id=c.user_a)))`, [conversationId, user.id]);
        if (c) emitUser(c.user_a === user.id ? c.user_b : c.user_a, 'dm:typing', { conversationId });
      } catch { /* best effort */ }
    });
  });
  return io;
}

export function emitTo(room, event, payload) {
  if (io) io.to(room).emit(event, payload);
}
export const emitUser = (userId, event, payload) => emitTo(`user:${userId}`, event, payload);

/** Force-disconnect sockets of a user (e.g. after a ban or logout everywhere). */
export async function kickUser(userId) {
  if (!io) return;
  const sockets = await io.in(`user:${userId}`).fetchSockets();
  sockets.forEach((s) => s.disconnect(true));
}
