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
    // Community chat rooms: members only, verified server-side.
    socket.on('chat:join', async (communityId, ack) => {
      try {
        if (!user || typeof communityId !== 'string') return ack?.({ ok: false });
        const m = await one(`SELECT 1 FROM community_members WHERE community_id=$1 AND user_id=$2 AND status='active'`, [communityId, user.id]);
        if (!m) return ack?.({ ok: false });
        socket.join(`chat:${communityId}`);
        ack?.({ ok: true });
      } catch { ack?.({ ok: false }); }
    });
    socket.on('chat:leave', (communityId) => { if (typeof communityId === 'string') socket.leave(`chat:${communityId}`); });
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
