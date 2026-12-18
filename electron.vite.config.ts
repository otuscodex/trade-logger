import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

// Edición Beta: TRADE_LOGGER_BETA=1 al compilar (ver src/shared/edition.ts).
const define = { __BETA__: JSON.stringify(process.env.TRADE_LOGGER_BETA === '1') }

export default defineConfig({
  main: { plugins: [externalizeDepsPlugin()], define },
  preload: { plugins: [externalizeDepsPlugin()], define },
  renderer: {
    define,
    root: resolve(__dirname, 'src/renderer'),
    build: { rollupOptions: { input: resolve(__dirname, 'src/renderer/index.html') } },
    plugins: [react()]
  }
})
