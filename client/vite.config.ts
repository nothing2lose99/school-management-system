import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // GitHub Pages (project page) phục vụ tại /<tên-repo>/ -> đặt BASE_PATH khi build.
  // Local dev / custom domain: mặc định '/'.
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
});
