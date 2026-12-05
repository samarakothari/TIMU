import { io } from 'socket.io-client';
import { API_BASE } from './client';

let socket = null;
export function getSocket() {
  if (!socket) {
    socket = io(API_BASE || undefined, { path: '/socket.io', withCredentials: true, autoConnect: true, transports: ['websocket', 'polling'] });
  }
  return socket;
}
export function resetSocket() {
  if (socket) { socket.disconnect(); socket = null; }
}
