import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5180,
    strictPort: true,
    // Lets a Cloudflare quick tunnel (cloudflared tunnel --url localhost:5180) reach the dev server.
    allowedHosts: ['.trycloudflare.com'],
    // Same-origin API in dev so the httpOnly auth cookie just works.
    proxy: { '/api': 'http://localhost:4000' },
  },
})
