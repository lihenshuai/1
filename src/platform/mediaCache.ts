import type { Track } from '../types'

interface CachedMedia {
  url: string
  /** 是否为需要手动 revoke 的 Blob URL */
  owned: boolean
}

type Loader = (track: Track) => Promise<CachedMedia>

const cache = new Map<string, CachedMedia>()
let loader: Loader | null = null

export function setMediaLoader(l: Loader): void {
  loader = l
}

/** 取得可播放 URL；同一曲目复用缓存，避免重复读盘。 */
export async function resolveMediaUrl(track: Track): Promise<string> {
  // 在线曲目：直链可能带时效，直接返回，不进 Blob 缓存
  if (track.mediaUrl) return track.mediaUrl
  const hit = cache.get(track.id)
  if (hit) return hit.url
  if (!loader) throw new Error('媒体加载器尚未初始化')
  const media = await loader(track)
  // 并发切歌时可能重复加载，保留先完成的一个即可
  const existing = cache.get(track.id)
  if (existing) {
    if (media.owned && media.url !== existing.url) URL.revokeObjectURL(media.url)
    return existing.url
  }
  cache.set(track.id, media)
  return media.url
}

/** 只保留当前曲及相邻曲目，防止 Blob URL 无限占用内存。 */
export function keepMedia(ids: string[]): void {
  const keep = new Set(ids)
  for (const [id, media] of cache) {
    if (keep.has(id)) continue
    if (media.owned) URL.revokeObjectURL(media.url)
    cache.delete(id)
  }
}

export function clearMedia(): void {
  keepMedia([])
}
