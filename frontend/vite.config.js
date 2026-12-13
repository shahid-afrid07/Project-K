import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    allowedHosts: ['projectk.sbs', 'www.projectk.sbs'],
    proxy: { '/api': 'http://localhost:8000' },
    port: 5173
  },
})
