import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so the build works at any URL.
  base: './',
  server: {
    // The IfcOpenShell server (server/README.md). Import, properties and export go
    // through it; the 3D view itself runs in the browser.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
})
