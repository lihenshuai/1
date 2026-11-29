import type { LyricLine, ScannedFile, Track } from '../types'

export const AUDIO_EXTS = [
  'mp3', 'flac', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'opus',
  'aiff', 'aif', 'ape', 'wma', 'mp2', 'webm',
] as const

export function extOf(name: string): string {
  const i = name.lastIndexOf('.')
  return i > 0 ? name.slice(i + 1).toLowerCase() : ''
}

export function isAudioName(name: string): boolean {
  return AUDIO_EXTS.includes(extOf(name) as (typeof AUDIO_EXTS)[number])
}

/** 去掉扩展名并转小写，用于同名 .lrc 匹配 */
export function baseKey(name: string): string {
  return name.replace(/\.[^.]+$/, '').toLowerCase()
}

/**
 * 从文件名推断 艺术家 / 标题。
 * 支持：`01 - Artist - Title.mp3`、`Artist - Title.mp3`、`Title.mp3`
 */
export function parseFileName(fileName: string): { artist: string; title: string } {
  let stem = fileName.replace(/\.[^.]+$/, '').trim()
  // 开头的曲目序号：01. / 01 - / 01_
  stem = stem.replace(/^\s*\d{1,3}\s*[.\-_]\s*/, '').trim()
  const parts = stem.split(/\s+[-–—]\s+/).map((s) => s.trim()).filter(Boolean)
  if (parts.length >= 2) {
    if (/^\d{1,3}$/.test(parts[0]) && parts.length >= 3) {
      return { artist: parts[1], title: parts.slice(2).join(' - ') }
    }
    return { artist: parts[0], title: parts.slice(1).join(' - ') }
  }
  return { artist: '未知艺术家', title: stem || fileName }
}

export function makeTrack(f: ScannedFile): Track {
  const { artist, title } = parseFileName(f.name)
  return {
    id: `local:${f.path}`,
    title,
    artist,
    album: '本地曲库',
    duration: 0,
    size: f.size,
    path: f.path,
    fileName: f.name,
    ext: extOf(f.name),
    file: f.file,
    coverSeed: `${title}|${artist}`,
    addedAt: f.modified ? f.modified * 1000 : Date.now(),
    source: 'local',
  }
}

export function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00'
  const s = Math.floor(sec % 60)
  const m = Math.floor(sec / 60) % 60
  const h = Math.floor(sec / 3600)
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m)
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export function formatTotalDuration(sec: number): string {
  if (!sec) return '0 分钟'
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return h > 0 ? `${h} 小时 ${m} 分` : `${m} 分钟`
}

export function formatSize(bytes: number): string {
  if (!bytes) return '—'
  const units = ['B', 'KB', 'MB', 'GB']
  let v = bytes
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i += 1
  }
  return `${v >= 10 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`
}

export function hashCode(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i += 1) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  }
  return h
}

/** 确定性生成封面渐变色，不依赖任何外部美术资源 */
export function coverColors(seed: string): { from: string; to: string; glow: string } {
  const h = Math.abs(hashCode(seed)) % 360
  return {
    from: `hsl(${h}, 72%, 66%)`,
    to: `hsl(${(h + 54) % 360}, 64%, 38%)`,
    glow: `hsl(${(h + 24) % 360}, 86%, 62%)`,
  }
}

const MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  mp2: 'audio/mpeg',
  flac: 'audio/flac',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
  wma: 'audio/x-ms-wma',
  aiff: 'audio/aiff',
  aif: 'audio/aiff',
  ape: 'audio/x-ape',
  webm: 'audio/webm',
}

export function mimeForExt(ext: string): string {
  return MIME[ext.toLowerCase()] ?? 'application/octet-stream'
}

/** 解析 LRC 时间轴，支持 [mm:ss]、[mm:ss.xx]、[mm:ss:xxx] 与多行同时间戳 */
export function parseLrc(text: string): LyricLine[] {
  const tag = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g
  const out: LyricLine[] = []
  for (const raw of text.split(/\r?\n/)) {
    const matches = [...raw.matchAll(tag)]
    if (!matches.length) continue
    const content = raw.replace(tag, '').trim()
    for (const m of matches) {
      const frac = m[3] ? Number(m[3].padEnd(3, '0')) / 1000 : 0
      const time = Number(m[1]) * 60 + Number(m[2]) + frac
      if (content) out.push({ time, text: content })
    }
  }
  return out.sort((a, b) => a.time - b.time)
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message
  if (typeof e === 'string') return e
  try {
    return JSON.stringify(e)
  } catch {
    return '未知错误'
  }
}
