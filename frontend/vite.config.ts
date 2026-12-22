import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // `npm run share`: the page calls /api on its own origin and Vite passes it to the backend,
    // so a single tunnel (e.g. a Cloudflare quick tunnel) serves both.
    proxy: { '/api': 'http://localhost:8000' },
    allowedHosts: ['.trycloudflare.com'],
  },
})
