import type { OnlineSong, PluginSong } from '../types'
import { errorMessage } from '../lib/metadata'

/** 所有插件调用的统一超时（毫秒）。规范约定 8 秒。 */
export const PLUGIN_TIMEOUT = 8000

/** 导入 URL 时的读取超时，与调用超时保持一致。 */
export const FETCH_TIMEOUT = 8000

/**
 * 给任意 Promise 套一层超时。超时后 Promise 立即 reject，
 * 但不会强行中断底层请求（插件内部的 fetch 应由其自身 AbortController 收尾）。
 */
export function withTimeout<T>(promise: Promise<T>, ms = PLUGIN_TIMEOUT, label = '插件调用超时'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(label)), ms)
    promise.then(
      (v) => {
        window.clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        window.clearTimeout(timer)
        reject(e)
      },
    )
  })
}

/** 把 unknown 收敛成可读的错误文本，避免把 [object Object] 抛给用户。 */
export function toMessage(e: unknown): string {
  return errorMessage(e)
}

/**
 * 归一化插件返回的歌曲：
 * - 过滤掉 id / title / artist 缺失或类型不对的脏数据
 * - duration 转数字，非法值归零
 * - 附加来源插件信息，生成去重键
 */
export function normalizeSong(
  raw: unknown,
  pluginId: string,
  pluginName: string,
): OnlineSong | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const id = o.id == null ? '' : String(o.id).trim()
  const title = o.title == null ? '' : String(o.title).trim()
  const artist = o.artist == null ? '' : String(o.artist).trim()
  if (!id || !title || !artist) return null
  const d = Number(o.duration)
  const album = o.album == null ? '' : String(o.album)
  const cover = o.cover == null ? '' : String(o.cover)
  const song: PluginSong = {
    id,
    title,
    artist,
    album: album || undefined,
    duration: Number.isFinite(d) && d > 0 ? d : undefined,
    cover: cover || undefined,
  }
  return { ...song, pluginId, pluginName, key: `${pluginId}:${id}` }
}

export function normalizeSongs(
  raw: unknown,
  pluginId: string,
  pluginName: string,
  limit = 100,
): OnlineSong[] {
  if (!Array.isArray(raw)) {
    throw new Error('返回值不是歌曲数组')
  }
  const out: OnlineSong[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    const s = normalizeSong(item, pluginId, pluginName)
    if (!s || seen.has(s.key)) continue
    seen.add(s.key)
    out.push(s)
    if (out.length >= limit) break
  }
  return out
}

/** 按 `标题|艺术家` 归一化去重，用于多插件结果合并。 */
export function dedupeSongs(songs: OnlineSong[]): OnlineSong[] {
  const out: OnlineSong[] = []
  const seen = new Set<string>()
  for (const s of songs) {
    const k = `${s.title}|${s.artist}`.toLowerCase().replace(/\s+/g, '')
    if (seen.has(k)) continue
    seen.add(k)
    out.push(s)
  }
  return out
}
