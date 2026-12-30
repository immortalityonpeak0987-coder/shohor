import { defineConfig } from 'vite';

export default defineConfig({
  base: '/shohor/',
  server: {
    port: 5173,
    strictPort: false,
    open: false,
  },
  build: {
    target: 'es2022',
  },
});
