import { mimeForExt } from '../lib/metadata'
import { bytesToBase64 } from '../lib/downloader'
import type { ScanResult, ScannedFile, Track } from '../types'

interface ScanSummary {
  path: string
  files: ScannedFile[]
  truncated: boolean
}

/** Tauri 2 的 IPC 二进制响应在不同版本可能表现为 ArrayBuffer / Uint8Array / number[] */
function toBytes(raw: unknown): Uint8Array {
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw)
  if (raw instanceof Uint8Array) return raw
  if (Array.isArray(raw)) return Uint8Array.from(raw as number[])
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>
    if (Array.isArray(obj.data)) return Uint8Array.from(obj.data as number[])
    if (obj.data instanceof ArrayBuffer) return new Uint8Array(obj.data)
  }
  return new Uint8Array(0)
}

function baseName(path: string): string {
  return path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || path
}

export async function pickFolder(): Promise<ScanResult | null> {
  const { open } = await import('@tauri-apps/plugin-dialog')
  const selected = await open({
    directory: true,
    multiple: false,
    title: '选择音乐文件夹',
  })
  if (!selected || typeof selected !== 'string') return null

  const { invoke } = await import('@tauri-apps/api/core')
  const summary = await invoke<ScanSummary>('scan_music_dir', {
    path: selected,
    recursive: true,
  })
  return {
    files: summary.files,
    label: baseName(selected),
    folderPath: selected,
    truncated: summary.truncated,
  }
}

export async function loadBytes(track: Track): Promise<{ url: string; owned: boolean }> {
  const { invoke, convertFileSrc } = await import('@tauri-apps/api/core')
  try {
    const raw = await invoke('read_audio_file', { path: track.path })
    const bytes = toBytes(raw)
    if (!bytes.length) throw new Error('音频文件为空')
    const blob = new Blob([bytes as BlobPart], { type: mimeForExt(track.ext) })
    return { url: URL.createObjectURL(blob), owned: true }
  } catch {
    // 兜底：直接走 asset 协议（此时频谱可能因跨域而静音，但至少能播放）
    return { url: convertFileSrc(track.path), owned: false }
  }
}

export async function readLyrics(track: Track): Promise<string> {
  const { invoke } = await import('@tauri-apps/api/core')
  try {
    return await invoke<string>('read_local_lrc', { path: track.path })
  } catch {
    return ''
  }
}

/** 只读文件头部若干字节，用于解析 ID3v2 内嵌封面。 */
export async function readFileHead(track: Track, maxBytes: number): Promise<Uint8Array> {
  const { invoke } = await import('@tauri-apps/api/core')
  try {
    return toBytes(await invoke('read_file_head', { path: track.path, maxBytes }))
  } catch {
    return new Uint8Array(0)
  }
}

/**
 * 把下载好的字节交给 Rust 侧写入用户指定的目录。
 * 用 base64 通过 IPC 传输（插件返回的是 http 直链，让前端 fetch 便于统一进度与超时，
 * Rust 只负责落盘，避免引入额外的 HTTP crate 与证书链）。
 */
export async function saveDownloadedFile(
  bytes: Uint8Array,
  fileName: string,
  dir: string,
): Promise<string> {
  const { invoke } = await import('@tauri-apps/api/core')
  const cleanDir = dir.replace(/[\\/]+$/, '')
  const path = cleanDir ? `${cleanDir}/${fileName}` : fileName
  await invoke('write_binary_file', { path, dataBase64: bytesToBase64(bytes) })
  return path
}

export async function chooseDownloadDir(): Promise<string> {
  const { open } = await import('@tauri-apps/plugin-dialog')
  const selected = await open({
    directory: true,
    multiple: false,
    title: '选择下载文件夹',
  })
  return typeof selected === 'string' ? selected : ''
}
