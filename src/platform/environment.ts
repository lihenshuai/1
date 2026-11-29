/**
 * 运行模式检测。
 * 桌面端：Tauri WebView，注入 __TAURI_INTERNALS__。
 * 浏览器端：Vite dev server 或静态托管，走 File API。
 *
 * 这一层是「双模式」的唯一入口，上层业务代码不感知差异。
 */
export const IS_TAURI =
  typeof window !== 'undefined' &&
  Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__)

export const MODE_LABEL = IS_TAURI ? '桌面模式' : '浏览器预览模式'
export const MODE_HINT = IS_TAURI
  ? '通过 Tauri 读取本机文件夹'
  : '浏览器预览：使用 File API 读取所选文件夹'
