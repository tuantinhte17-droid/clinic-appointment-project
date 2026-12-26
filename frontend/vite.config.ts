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
  build: {
    rollupOptions: {
      output: {
        // Thư viện ít thay đổi tách file riêng: trình duyệt cache lâu, sửa code app không bắt tải lại
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'react';
          if (/[\\/]node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/.test(id)) return 'motion';
          if (/[\\/]node_modules[\\/](socket\.io-client|engine\.io-client|socket\.io-parser|engine\.io-parser)[\\/]/.test(id)) return 'socket';
          return undefined;
        }
      }
    }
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
