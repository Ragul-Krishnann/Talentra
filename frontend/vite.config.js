import process from 'node:process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The browser always talks to http://localhost:5173. Vite forwards /api to Flask, so the
// session cookie is same-origin and no CORS / localhost-vs-127.0.0.1 mismatch can occur.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: 'localhost',
    port: 5173,
    proxy: {
      '/api': { target: process.env.TALENTRA_API_TARGET || 'http://127.0.0.1:5000', changeOrigin: false },
    },
  },
  build: { chunkSizeWarningLimit: 900 },
})
