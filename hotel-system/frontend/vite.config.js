import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    port: 3000,
    // Dev với Worker local (`wrangler dev` mặc định cổng 8787)
    proxy: {
      '/api': { target: 'http://localhost:8787', changeOrigin: true },
    },
  }
})
