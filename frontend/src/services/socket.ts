import { io, type Socket } from 'socket.io-client';
import { TOKEN_KEY } from './api';

/**
 * URL Socket.IO:
 * - VITE_SOCKET_URL nếu có
 * - nếu VITE_API_URL là URL tuyệt đối -> dùng origin của nó (cùng server Flask)
 * - còn lại: cùng origin với trang (dev đi qua proxy /socket.io của Vite)
 */
const getSocketUrl = (): string | undefined => {
  const explicit = import.meta.env.VITE_SOCKET_URL;
  if (explicit) return explicit;
  const apiUrl = import.meta.env.VITE_API_URL;
  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    try {
      return new URL(apiUrl).origin;
    } catch {
      /* bỏ qua */
    }
  }
  return undefined;
};

/** Backend (sockets.py) yêu cầu JWT trong `auth.token`, rồi tự join room "user:<id>". */
export const createSocket = (): Socket | null => {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  const opts = { auth: { token }, transports: ['websocket', 'polling'], reconnectionAttempts: 10 };
  const url = getSocketUrl();
  return url ? io(url, opts) : io(opts);
};
