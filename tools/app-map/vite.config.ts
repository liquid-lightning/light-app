import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// A static site: the map's data and screenshots are files `bun run data` writes to `public/data`.
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
