import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // MapLibre 6 locates its worker file relative to its own module, which pre-bundling would move.
  optimizeDeps: { exclude: ['maplibre-gl'] },
})
