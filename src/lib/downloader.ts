import { extOf } from './metadata'

export interface DownloadedBytes {
  bytes: Uint8Array
  mime: string
}

/** 从 mime 推断扩展名，供下载文件命名。 */
export function extFromMime(mime: string, url = ''): string {
  const m = mime.toLowerCase().split(';')[0].trim()
  const map: Record<string, string> = {
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/wave': 'wav',
    'audio/flac': 'flac',
    'audio/mp4': 'm4a',
    'audio/x-m4a': 'm4a',
    'audio/aac': 'aac',
    'audio/ogg': 'ogg',
    'audio/webm': 'webm',
    'audio/x-aiff': 'aiff',
  }
  if (map[m]) return map[m]
  const clean = url.split(/[?#]/)[0]
  const e = extOf(clean)
  if (e && /^[a-z0-9]{1,5}$/i.test(e)) return e.toLowerCase()
  return 'mp3'
}

/** 生成安全的下载文件名：`艺术家 - 标题.ext` */
export function downloadFileName(title: string, artist: string, ext: string): string {
  const sanitize = (s: string) =>
    s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
  const a = sanitize(artist || '未知艺术家')
  const t = sanitize(title || '未命名')
  return `${a} - ${t}.${ext}`.slice(0, 140)
}

/**
 * 抓取媒体字节并回报进度。用 ReadableStream 逐块读取，
 * 这样进度条是真实的字节进度，而不是假动画。
 * 所有请求都支持 AbortSignal（取消下载）与浏览器原生超时保护。
 */
export async function fetchBytesWithProgress(
  url: string,
  headers: Record<string, string> | undefined,
  onProgress: (received: number, total: number) => void,
  signal?: AbortSignal,
): Promise<DownloadedBytes> {
  const res = await fetch(url, { headers, signal })
  if (!res.ok) throw new Error(`下载失败：HTTP ${res.status}`)

  const mime = res.headers.get('content-type') || 'application/octet-stream'
  const lenHeader = Number(res.headers.get('content-length') || 0)
  const total = Number.isFinite(lenHeader) && lenHeader > 0 ? lenHeader : 0

  if (!res.body) {
    const buf = await res.arrayBuffer()
    const bytes = new Uint8Array(buf)
    onProgress(bytes.length, bytes.length)
    return { bytes, mime }
  }

  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let received = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        chunks.push(value)
        received += value.length
        onProgress(received, total || received)
      }
    }
  } finally {
    reader.releaseLock()
  }
  const bytes = new Uint8Array(received)
  let offset = 0
  for (const c of chunks) {
    bytes.set(c, offset)
    offset += c.length
  }
  onProgress(bytes.length, total || bytes.length)
  return { bytes, mime }
}

/** Uint8Array → base64（分块避免 apply 参数过长）。 */
export function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(bin)
}

/** 判断是否为浏览器可直接 fetch 的同源/内联地址。 */
export function isInlineOrRelative(url: string): boolean {
  return /^(data:|blob:|\/|\.\/|\.\.\/)/i.test(url) || !/^[a-z][a-z0-9+.-]*:\/\//i.test(url)
}
