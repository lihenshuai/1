/// <reference types="vite/client" />

interface Window {
  /** Tauri 2 注入的 IPC 运行时 */
  __TAURI_INTERNALS__?: unknown
  /** Tauri 1 / withGlobalTauri 兼容标记 */
  __TAURI__?: unknown
}
