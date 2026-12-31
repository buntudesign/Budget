import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  publicDir: false,
  server: { host: '127.0.0.1', cors: false },
  preview: { host: '127.0.0.1', cors: false },
  build: { target: 'es2022', sourcemap: false, assetsInlineLimit: 0 },
})
