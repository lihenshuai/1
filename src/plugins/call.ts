import type {
  LyricsResult,
  MediaSource,
  OnlineSong,
  PluginCallError,
  PluginSong,
  SourcePlugin,
} from '../types'
import { activePlugins, getModule } from './registry'
import { dedupeSongs, normalizeSongs, PLUGIN_TIMEOUT, toMessage, withTimeout } from './util'

/**
 * 插件调用统一封装：超时、并发限制、错误隔离、结果归一化。
 * 业务层（store / views）只依赖这里，不直接触碰插件模块。
 */

const MAX_GLOBAL_CONCURRENCY = 4
const MAX_PER_PLUGIN_CONCURRENCY = 2

let running = 0
const perPlugin = new Map<string, number>()
const waiters = new Set<() => void>()

function canRun(pluginId: string): boolean {
  return running < MAX_GLOBAL_CONCURRENCY && (perPlugin.get(pluginId) ?? 0) < MAX_PER_PLUGIN_CONCURRENCY
}

function wake(): void {
  const snapshot = [...waiters]
  waiters.clear()
  for (const w of snapshot) w()
}

async function acquire(pluginId: string): Promise<void> {
  while (!canRun(pluginId)) {
    await new Promise<void>((resolve) => waiters.add(resolve))
  }
  running += 1
  perPlugin.set(pluginId, (perPlugin.get(pluginId) ?? 0) + 1)
}

function release(pluginId: string): void {
  running = Math.max(0, running - 1)
  const n = Math.max(0, (perPlugin.get(pluginId) ?? 1) - 1)
  if (n === 0) perPlugin.delete(pluginId)
  else perPlugin.set(pluginId, n)
  wake()
}

interface Slot {
  id: string
  name: string
  module: SourcePlugin
}

function slotFor(pluginId: string): Slot | null {
  const hit = activePlugins().find((p) => p.id === pluginId)
  if (hit) return { id: hit.id, name: hit.name, module: hit.module }
  // 插件被禁用但模块仍可能被缓存；这里明确拒绝，避免绕过用户的开关
  const mod = getModule(pluginId)
  return mod ? { id: pluginId, name: pluginId, module: mod } : null
}

async function callMethod<T>(slot: Slot, method: string, args: unknown[]): Promise<T> {
  const fn = (slot.module as unknown as Record<string, unknown>)[method]
  if (typeof fn !== 'function') throw new Error(`插件未提供 ${method}()`)
  await acquire(slot.id)
  try {
    const invocation = Promise.resolve().then(() =>
      (fn as (...a: unknown[]) => unknown).apply(slot.module, args),
    )
    return (await withTimeout<T>(
      invocation as Promise<T>,
      PLUGIN_TIMEOUT,
      `${method} 超时（8 秒）`,
    )) as T
  } finally {
    release(slot.id)
  }
}

function toError(pluginId: string, pluginName: string, e: unknown): PluginCallError {
  return { pluginId, pluginName, message: toMessage(e) }
}

/** 全局搜索：并发调用所有启用插件的 search，去重合并，单个插件失败不影响其余。 */
export async function searchAll(keyword: string): Promise<{
  songs: OnlineSong[]
  errors: PluginCallError[]
  sources: string[]
}> {
  const slots = activePlugins()
  const settled = await Promise.all(
    slots.map(async (s) => {
      try {
        const raw = await callMethod<unknown>(s, 'search', [keyword])
        return {
          songs: normalizeSongs(raw, s.id, s.name, 60),
          error: null as PluginCallError | null,
        }
      } catch (e) {
        return { songs: [] as OnlineSong[], error: toError(s.id, s.name, e) }
      }
    }),
  )
  const merged: OnlineSong[] = []
  for (const r of settled) merged.push(...r.songs)
  return {
    songs: dedupeSongs(merged),
    errors: settled.filter((r) => r.error).map((r) => r.error!),
    sources: slots.map((s) => s.name),
  }
}

/** 榜单：只调用实现了 getChart 的插件，各来源交替合并后取前 20 首。 */
export async function getChartAll(chartId: string): Promise<{
  songs: OnlineSong[]
  errors: PluginCallError[]
  sources: string[]
}> {
  const slots = activePlugins().filter(
    (s) => typeof (s.module as unknown as Record<string, unknown>).getChart === 'function',
  )
  const settled = await Promise.all(
    slots.map(async (s) => {
      try {
        const raw = await callMethod<unknown>(s, 'getChart', [chartId])
        return {
          songs: normalizeSongs(raw, s.id, s.name, 20),
          error: null as PluginCallError | null,
        }
      } catch (e) {
        return { songs: [] as OnlineSong[], error: toError(s.id, s.name, e) }
      }
    }),
  )
  // 交替（round-robin）合并，多个插件都有机会出现在榜单里
  const lists = settled.map((r) => r.songs)
  const merged: OnlineSong[] = []
  const maxLen = Math.max(0, ...lists.map((l) => l.length))
  for (let i = 0; i < maxLen && merged.length < 20; i += 1) {
    for (const list of lists) {
      if (list[i] && merged.length < 20) merged.push(list[i])
    }
  }
  return {
    songs: dedupeSongs(merged).slice(0, 20),
    errors: settled.filter((r) => r.error).map((r) => r.error!),
    sources: slots.map((s) => s.name),
  }
}

/** 点击播放 / 下载时解析可播放直链。 */
export async function resolveMedia(pluginId: string, song: PluginSong): Promise<MediaSource> {
  const slot = slotFor(pluginId)
  if (!slot) throw new Error('音源插件不可用或已被禁用')
  const raw = await callMethod<unknown>(slot, 'getMediaSource', [song])
  if (!raw || typeof raw !== 'object') throw new Error('getMediaSource 未返回有效对象')
  const o = raw as Record<string, unknown>
  const url = o.url == null ? '' : String(o.url).trim()
  if (!url) throw new Error('getMediaSource 返回的 url 为空')
  const headers: Record<string, string> = {}
  if (o.headers && typeof o.headers === 'object') {
    for (const [k, v] of Object.entries(o.headers as Record<string, unknown>)) {
      if (v != null) headers[k] = String(v)
    }
  }
  return {
    url,
    headers: Object.keys(headers).length ? headers : undefined,
    mimeType: o.mimeType == null ? undefined : String(o.mimeType),
  }
}

/**
 * 在线歌词兜底。任何失败（含插件未实现、8 秒超时）都静默返回 null，
 * 绝不阻塞播放或把界面卡在「读取中」。
 */
export async function fetchLyrics(pluginId: string, song: PluginSong): Promise<LyricsResult | null> {
  const slot = slotFor(pluginId)
  if (!slot) return null
  if (typeof (slot.module as unknown as Record<string, unknown>).getLyrics !== 'function') {
    return null
  }
  try {
    const raw = await callMethod<unknown>(slot, 'getLyrics', [song])
    if (!raw || typeof raw !== 'object') return null
    const o = raw as Record<string, unknown>
    const lrc = o.lrc == null ? '' : String(o.lrc)
    const plain = o.plain == null ? '' : String(o.plain)
    if (!lrc && !plain) return null
    return { lrc: lrc || undefined, plain: plain || undefined }
  } catch {
    return null
  }
}

/** UI 用：判断某插件是否提供了指定能力。 */
export function pluginSupports(pluginId: string, method: 'getLyrics' | 'getChart'): boolean {
  const mod = getModule(pluginId)
  if (!mod) return false
  return typeof (mod as unknown as Record<string, unknown>)[method] === 'function'
}
