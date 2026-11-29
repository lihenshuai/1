import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Tauri 在真机/移动端调试时会注入 TAURI_DEV_HOST
const host = process.env.TAURI_DEV_HOST

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  // 让 Tauri CLI 能在启动 dev server 时判断端口是否就绪
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: 'ws', host, port: 1421 } : undefined,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  envPrefix: ['VITE_', 'TAURI_'],
  build: {
    // Tauri 桌面端 WebView 支持的最小版本，同时兼容现代浏览器
    target: 'es2021',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
})
