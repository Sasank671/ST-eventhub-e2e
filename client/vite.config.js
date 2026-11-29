import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// API_PORT lets the Playwright run point the dev server at the test API (4010).
const apiPort = process.env.API_PORT || 4000;

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.WEB_PORT || 5173),
    strictPort: true,
    proxy: { '/api': `http://localhost:${apiPort}` },
  },
});
