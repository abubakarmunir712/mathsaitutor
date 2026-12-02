import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5180,
    strictPort: true,
    // Same-origin API in dev so the httpOnly auth cookie just works.
    proxy: { '/api': 'http://localhost:4000' },
  },
})
