import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const BACKEND = 'http://localhost:5005';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }
  },
  server: {
    // 5173 khớp với CORS_ORIGINS mặc định của backend
    port: 5173,
    proxy: {
      '/api': { target: BACKEND, changeOrigin: true, secure: false },
      // Socket.IO: lịch mới, cập nhật trạng thái, thanh toán đặt cọc
      '/socket.io': { target: BACKEND, changeOrigin: true, ws: true }
    }
  }
});
