/**
 * Media Session API 集成（Phase 8）。
 *
 * 把播放状态暴露给操作系统的媒体控制中心与全局媒体键：锁屏 / 通知栏显示曲名、
 * 封面、进度，键盘或耳机上的播放/暂停/上一首/下一首/快进快退直接控制应用。
 *
 * 设计原则：
 * - 全程能力检测，`navigator.mediaSession` 不存在时所有函数静默 no-op（老浏览器 / webview 降级）。
 * - action handlers 只注册一次，回调由调用方（store）注入，避免模块反向依赖 store。
 * - artwork 优先用在线外链；本地曲目没有外链时用 canvas 画生成式渐变 data URL，
 *   保证控制中心永远有封面可显示，不复制任何第三方美术资源。
 * - positionState 做秒级节流，避免 timeupdate（~4Hz）高频调用。
 */
import { coverColors } from './metadata'
import type { Track } from '../types'

/** 媒体键回调，由 store 注入 */
export interface MediaSessionHandlers {
  onPlay: () => void
  onPause: () => void
  onStop: () => void
  onPrev: () => void
  onNext: () => void
  onSeekTo: (seconds: number) => void
  onSeekBy: (delta: number) => void
}

/** 轻量结构化类型：不同浏览器对 MediaSession 的 TS 声明不一致，这里只声明用到的部分。 */
interface MediaSessionLike {
  metadata: unknown
  playbackState: 'none' | 'paused' | 'playing'
  setActionHandler: (action: string, handler: ((details?: { seekTime?: number; offset?: number }) => void) | null) => void
  setPositionState?: (state: { duration: number; position: number; playbackRate: number }) => void
}
interface MediaMetadataCtor {
  new (info: {
    title?: string
    artist?: string
    album?: string
    artwork?: { src: string; sizes?: string; type?: string }[]
  }): unknown
}

function session(): MediaSessionLike | null {
  if (typeof navigator === 'undefined') return null
  const ms = (navigator as Navigator & { mediaSession?: MediaSessionLike }).mediaSession
  return ms ?? null
}
function metadataCtor(): MediaMetadataCtor | null {
  if (typeof window === 'undefined') return null
  const Ctor = (window as unknown as { MediaMetadata?: MediaMetadataCtor }).MediaMetadata
  return Ctor ?? null
}

/** 是否支持 Media Session（供 UI / 测试查询） */
export function isMediaSessionSupported(): boolean {
  return !!session() && !!metadataCtor()
}

let handlersBound = false

/** 注册全局媒体键回调。重复调用只会生效一次。 */
export function initMediaSession(handlers: MediaSessionHandlers): boolean {
  const ms = session()
  if (!ms || !metadataCtor()) return false
  if (handlersBound) return true
  try {
    const bind = (action: string, fn: (() => void) | ((d?: { seekTime?: number; offset?: number }) => void)) =>
      ms.setActionHandler(action, fn)
    bind('play', handlers.onPlay)
    bind('pause', handlers.onPause)
    bind('stop', handlers.onStop)
    bind('previoustrack', handlers.onPrev)
    bind('nexttrack', handlers.onNext)
    // seekto：跳到绝对时间；seekbackward / seekforward：相对偏移
    ms.setActionHandler('seekto', (d) => {
      if (d && typeof d.seekTime === 'number' && Number.isFinite(d.seekTime)) handlers.onSeekTo(d.seekTime)
    })
    ms.setActionHandler('seekbackward', (d) => handlers.onSeekBy(-(d?.offset ?? 10)))
    ms.setActionHandler('seekforward', (d) => handlers.onSeekBy(d?.offset ?? 10))
    handlersBound = true
  } catch {
    /* 个别 webview 只实现部分 action，忽略即可 */
  }
  return true
}

/** canvas 生成式封面缓存：同一 seed+title 只画一次 */
const artCache = new Map<string, string>()
function generatedArtwork(seed: string, title: string): string {
  const key = `${seed}|${title}`
  const cached = artCache.get(key)
  if (cached) return cached
  try {
    if (typeof document === 'undefined') return ''
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const ctx = c.getContext('2d')
    if (!ctx) return ''
    const { from, to } = coverColors(seed)
    const grad = ctx.createLinearGradient(0, 0, 256, 256)
    grad.addColorStop(0, from)
    grad.addColorStop(1, to)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = 'rgba(255,255,255,0.88)'
    ctx.font = 'bold 118px -apple-system, "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(title.trim()?.[0] ?? '♪', 128, 132)
    const url = c.toDataURL('image/png')
    if (artCache.size < 200) artCache.set(key, url)
    return url
  } catch {
    return ''
  }
}

export interface MediaTrackInfo {
  /** 曲目 id，供内嵌封面回查；可选 */
  id?: string
  title: string
  artist: string
  album: string
  cover?: string
  coverSeed: string
}

let metadataSeq = 0

/**
 * 同步当前曲目的元数据与封面。
 * 封面优先级：在线外链 → 生成式渐变 data URL；调用方可在别处异步解析内嵌封面后再次调用本函数覆盖。
 */
export function syncMediaMetadata(info: MediaTrackInfo | null): void {
  const ms = session()
  const Ctor = metadataCtor()
  if (!ms || !Ctor) return
  if (!info) {
    try { ms.metadata = null } catch { /* noop */ }
    return
  }
  const seq = ++metadataSeq
  const artworkSrc = info.cover || generatedArtwork(info.coverSeed, info.title)
  const artwork = artworkSrc ? [{ src: artworkSrc, sizes: '256x256', type: artworkSrc.startsWith('data:') ? 'image/png' : undefined }] : []
  try {
    ms.metadata = new Ctor({
      title: info.title || '未知曲目',
      artist: info.artist || '未知艺术家',
      album: info.album || 'Cadence',
      artwork,
    })
  } catch {
    /* 某些媒体源字段格式异常时忽略 */
  }
  // 本地 MP3 内嵌封面异步解析完成后，若仍是当前曲目则用真封面覆盖生成式封面
  if (!info.cover && seq === metadataSeq) {
    void resolveEmbedded(info).then((url) => {
      if (!url || seq !== metadataSeq) return
      try {
        const C = metadataCtor()
        if (!C) return
        ms.metadata = new C({
          title: info.title || '未知曲目',
          artist: info.artist || '未知艺术家',
          album: info.album || 'Cadence',
          artwork: [{ src: url, sizes: '512x512' }],
        })
      } catch { /* noop */ }
    })
  }
}

/** 仅当曲目是本地 MP3 时尝试解析内嵌封面；复用 id3.ts 的缓存。 */
async function resolveEmbedded(info: MediaTrackInfo): Promise<string | null> {
  // 动态 import 避免把 ID3 解析代码打进首屏；track 信息在调用方补齐后传入
  const track = embeddedLookup?.(info)
  if (!track) return null
  try {
    const { getEmbeddedCover } = await import('./id3')
    return await getEmbeddedCover(track)
  } catch {
    return null
  }
}

/** 由调用方注入：根据 MediaTrackInfo 找回 Track（含文件句柄），用于解析内嵌封面。 */
let embeddedLookup: ((info: MediaTrackInfo) => Track | null) | null = null
export function setEmbeddedCoverLookup(fn: (info: MediaTrackInfo) => Track | null): void {
  embeddedLookup = fn
}

/** 同步播放 / 暂停状态 */
export function syncPlaybackState(playing: boolean): void {
  const ms = session()
  if (!ms) return
  try {
    ms.playbackState = playing ? 'playing' : 'paused'
  } catch { /* noop */ }
}

/** 同步进度（秒）。duration 非法或为 0 时跳过，避免抛错。 */
let lastPos = -1
let lastDur = -1
export function syncPositionState(position: number, duration: number): void {
  const ms = session()
  if (!ms || !ms.setPositionState) return
  if (!Number.isFinite(duration) || duration <= 0) return
  if (!Number.isFinite(position) || position < 0) return
  const pos = Math.min(Math.floor(position), Math.floor(duration))
  const dur = Math.floor(duration)
  if (pos === lastPos && dur === lastDur) return
  lastPos = pos
  lastDur = dur
  try {
    ms.setPositionState({ duration: dur, position: pos, playbackRate: 1 })
  } catch { /* noop */ }
}

/** 清空媒体会话（例如清空曲库时） */
export function clearMediaSession(): void {
  const ms = session()
  if (!ms) return
  try {
    ms.metadata = null
    ms.playbackState = 'none'
  } catch { /* noop */ }
  lastPos = -1
  lastDur = -1
}
