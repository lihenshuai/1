/**
 * 歌单备份文件的构建、解析与读写（Phase 7）。
 *
 * 只处理可序列化数据（SongRef / Playlist / CustomEqPreset），不碰本地文件句柄。
 * 解析层复用 persist.ts 的 normalize* 函数，确保「导入的文件」与「本地读取」走
 * 完全相同的脏数据规整规则——坏字段被丢弃而不是污染应用状态。
 *
 * 文件读写用纯 Web API（<input type=file> + Blob 下载），在浏览器与 Tauri webview
 * 下都可用，无需新增 Rust 命令。
 */
import {
  normalizeCustomEqPresets,
  normalizePlaylists,
  normalizeSongRefs,
} from './persist'
import type {
  BackupPayload,
  BackupPreview,
  CustomEqPreset,
  Playlist,
  SongRef,
} from '../types'

const APP = 'cadence'
const FORMAT = 'playlists'
const VERSION = 1

/** 构造一份版本化备份快照。 */
export function buildBackup(
  favorites: SongRef[],
  playlists: Playlist[],
  customEqPresets: CustomEqPreset[],
): BackupPayload {
  return {
    app: APP,
    format: FORMAT,
    version: VERSION,
    exportedAt: Date.now(),
    data: {
      favorites,
      playlists,
      customEqPresets,
    },
  }
}

export type ParseBackupResult =
  | { ok: true; preview: BackupPreview }
  | { ok: false; error: string }

/**
 * 解析备份文本：先做结构/版本校验，再用 normalize* 规整数据，最后给出预览统计。
 * 任何异常都返回可读错误，不抛出，调用方直接展示。
 */
export function parseBackup(text: string): ParseBackupResult {
  let obj: unknown
  try {
    obj = JSON.parse(text)
  } catch {
    return { ok: false, error: '文件不是有效的 JSON' }
  }
  if (!obj || typeof obj !== 'object') {
    return { ok: false, error: '备份文件内容为空或格式不对' }
  }
  const root = obj as Record<string, unknown>
  if (root.app !== APP || root.format !== FORMAT) {
    return { ok: false, error: '这不是 Cadence 的歌单备份文件' }
  }
  if (root.version !== VERSION) {
    const v = typeof root.version === 'number' ? root.version : '未知'
    return { ok: false, error: `备份版本不兼容（文件为 ${v}，当前支持 ${VERSION}）` }
  }
  const data = root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : {}
  const favorites = normalizeSongRefs(data.favorites)
  const playlists = normalizePlaylists(data.playlists)
  const customEqPresets = normalizeCustomEqPresets(data.customEqPresets)
  const payload: BackupPayload = {
    app: APP,
    format: FORMAT,
    version: VERSION,
    exportedAt: typeof root.exportedAt === 'number' ? root.exportedAt : Date.now(),
    data: { favorites, playlists, customEqPresets },
  }
  const preview: BackupPreview = {
    favorites: favorites.length,
    playlists: playlists.length,
    songs: playlists.reduce((n, p) => n + p.songs.length, 0),
    customEqPresets: customEqPresets.length,
    playlistNames: playlists.map((p) => p.name),
    exportedAt: payload.exportedAt,
    payload,
  }
  return { ok: true, preview }
}

/** 生成带时间戳的备份文件名，例如 cadence-playlists-20261117-130734.json */
export function backupFileName(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  const stamp = `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`
  return `cadence-playlists-${stamp}.json`
}

/**
 * 触发浏览器下载。用 Blob + 临时 <a download>，浏览器与 Tauri webview 均支持。
 */
export function downloadBackup(payload: BackupPayload, fileName = backupFileName()): void {
  const json = JSON.stringify(payload, null, 2)
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // 给下载一点时间再释放 URL
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * 弹出文件选择框读取备份文本。返回 null 表示用户取消。
 * 用文件输入而非 Tauri dialog，避免为纯文本读写引入额外 Rust 命令。
 */
export function pickBackupFile(): Promise<{ text: string; name: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.style.display = 'none'
    document.body.appendChild(input)

    let settled = false
    const safety = window.setTimeout(() => finish(null), 60_000)
    const finish = (value: { text: string; name: string } | null) => {
      if (settled) return
      settled = true
      window.clearTimeout(safety)
      input.remove()
      resolve(value)
    }

    input.addEventListener('change', async () => {
      const file = input.files?.[0]
      if (!file) return finish(null)
      try {
        const text = await file.text()
        finish({ text, name: file.name })
      } catch {
        finish(null)
      }
    })
    input.addEventListener('cancel', () => finish(null))
    input.click()
  })
}
