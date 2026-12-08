import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  // MapLibre 6 locates its worker file relative to its own module, which pre-bundling would move.
  optimizeDeps: { exclude: ['maplibre-gl'] },
})
