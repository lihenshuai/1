import type { SourcePlugin, StoredPlugin } from '../types'
import { FETCH_TIMEOUT, toMessage, withTimeout } from './util'

/**
 * 音源插件注册表。
 *
 * 职责边界：只负责「读入文本 → ESM 求值 → 校验导出 → 注册/持久化」，
 * 不调用任何插件函数（search 等），也不发起任何音乐平台请求。
 * 真正调用插件的封装在 ./call.ts。
 *
 * 持久化策略：localStorage 保存源码文本（而非仅 URL），这样重启后即使
 * 原 URL 已失效也能重建模块；上限 512 KB，避免占满配额。
 */

const STORAGE_KEY = 'cadence.plugins'
const MAX_CODE_BYTES = 512 * 1024

/** 运行时模块表：id -> 已求值的 ESM 命名空间 */
const modules = new Map<string, SourcePlugin>()
let hydrated = false

type ModuleNamespace = Record<string, unknown>

interface LoadedMeta {
  id: string
  name: string
  version: string
  description?: string
}

function readStore(): StoredPlugin[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (p): p is StoredPlugin =>
        !!p && typeof p === 'object' && typeof (p as StoredPlugin).id === 'string',
    )
  } catch {
    return []
  }
}

function writeStore(list: StoredPlugin[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    // 配额不足或隐私模式：本次会话内仍可用（modules 表在内存里）
  }
}

/**
 * 以 ESM 方式求值插件源码。
 * 用 blob: URL + 原生 dynamic import，而不是 eval；导入阶段不执行任何插件函数。
 * `/* @vite-ignore *\/` 让 Vite 不对这个动态 import 做静态分析/预打包。
 */
async function evaluate(code: string): Promise<ModuleNamespace> {
  const blobUrl = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
  try {
    const mod = await withTimeout(
      import(/* @vite-ignore */ blobUrl) as Promise<ModuleNamespace>,
      FETCH_TIMEOUT,
      '插件求值超时（8 秒）',
    )
    return mod && typeof mod === 'object' ? mod : {}
  } finally {
    URL.revokeObjectURL(blobUrl)
  }
}

/** 兼容具名导出与 `export default { ... }` 两种写法。 */
function mergeDefault(ns: ModuleNamespace): ModuleNamespace {
  const d = ns.default
  if (d && typeof d === 'object') return { ...ns, ...(d as ModuleNamespace) }
  return ns
}

function readMeta(ns: ModuleNamespace): LoadedMeta {
  const m = ns.meta
  if (!m || typeof m !== 'object') {
    throw new Error('插件缺少 meta（需要 { id, name, version }）')
  }
  const o = m as Record<string, unknown>
  const id = o.id == null ? '' : String(o.id).trim()
  const name = o.name == null ? '' : String(o.name).trim()
  if (!id || !name) throw new Error('插件 meta 缺少 id 或 name')
  return {
    id,
    name,
    version: o.version == null ? '0.0.0' : String(o.version),
    description: o.description == null ? undefined : String(o.description),
  }
}

function validate(ns: ModuleNamespace): SourcePlugin {
  if (typeof ns.search !== 'function') throw new Error('插件缺少必需导出 search()')
  if (typeof ns.getMediaSource !== 'function') {
    throw new Error('插件缺少必需导出 getMediaSource()')
  }
  return ns as unknown as SourcePlugin
}

function capabilities(ns: ModuleNamespace): StoredPlugin['capabilities'] {
  return {
    search: typeof ns.search === 'function',
    getMediaSource: typeof ns.getMediaSource === 'function',
    getLyrics: typeof ns.getLyrics === 'function',
    getChart: typeof ns.getChart === 'function',
  }
}

function byteLength(s: string): number {
  return new Blob([s]).size
}

/**
 * 安装（或按 meta.id 覆盖）一个插件。
 * 校验与求值失败时抛错，不写入存储，也不污染已有插件。
 */
export async function installPlugin(
  code: string,
  origin: string,
): Promise<{ plugin: StoredPlugin; replaced: boolean }> {
  if (!code || !code.trim()) throw new Error('插件内容为空')
  if (byteLength(code) > MAX_CODE_BYTES) {
    throw new Error(`插件超过 512 KB 上限（${Math.round(byteLength(code) / 1024)} KB）`)
  }
  const ns = mergeDefault(await evaluate(code))
  const meta = readMeta(ns)
  const module = validate(ns)

  const record: StoredPlugin = {
    id: meta.id,
    name: meta.name,
    version: meta.version,
    description: meta.description,
    origin,
    code,
    enabled: true,
    status: 'ok',
    capabilities: capabilities(ns),
    addedAt: Date.now(),
  }

  const list = readStore()
  const idx = list.findIndex((p) => p.id === record.id)
  const replaced = idx >= 0
  if (replaced) {
    // 覆盖时沿用用户已设置的启用状态
    record.enabled = list[idx].enabled
    list[idx] = record
  } else {
    list.push(record)
  }
  writeStore(list)
  modules.set(record.id, module)
  return { plugin: record, replaced }
}

/** 从 URL 读入插件文本（8 秒超时），再走安装流程。 */
export async function installFromUrl(url: string): Promise<StoredPlugin> {
  const target = url.trim()
  if (!target) throw new Error('请填写插件 URL')
  let res: Response
  try {
    const ctrl = new AbortController()
    const timer = window.setTimeout(() => ctrl.abort(), FETCH_TIMEOUT)
    try {
      res = await fetch(target, { signal: ctrl.signal })
    } finally {
      window.clearTimeout(timer)
    }
  } catch (e) {
    throw new Error(`无法读取插件 URL：${toMessage(e)}`)
  }
  if (!res.ok) throw new Error(`插件 URL 返回 HTTP ${res.status}`)
  const text = await res.text()
  const { plugin } = await installPlugin(text, target)
  return plugin
}

/** 从本地 .js 文件读入安装。 */
export async function installFromFile(file: File): Promise<StoredPlugin> {
  if (!/\.m?js$/i.test(file.name)) throw new Error('请选择 .js 插件文件')
  const text = await file.text()
  const { plugin } = await installPlugin(text, `本地文件 · ${file.name}`)
  return plugin
}

/**
 * 启动恢复：把持久化记录里启用的插件重新求值。
 * 单个插件失败只把它标记为 error，不影响其它插件与应用启动。
 */
export async function hydratePlugins(): Promise<StoredPlugin[]> {
  if (hydrated) return readStore()
  hydrated = true
  const list = readStore()
  let changed = false
  for (const p of list) {
    if (!p.enabled) continue
    try {
      const ns = mergeDefault(await evaluate(p.code))
      const module = validate(ns)
      modules.set(p.id, module)
      if (p.status !== 'ok' || p.error) {
        p.status = 'ok'
        p.error = undefined
        changed = true
      }
    } catch (e) {
      p.status = 'error'
      p.error = toMessage(e)
      changed = true
    }
  }
  if (changed) writeStore(list)
  return list
}

/** 同步读取当前插件列表（UI 展示用）。 */
export function listPlugins(): StoredPlugin[] {
  return readStore()
}

export function getModule(id: string): SourcePlugin | null {
  return modules.get(id) ?? null
}

/** 返回当前可用（已启用 + 求值成功 + 模块已载入）的插件。 */
export function activePlugins(): { id: string; name: string; module: SourcePlugin }[] {
  return readStore()
    .filter((p) => p.enabled && p.status === 'ok')
    .map((p) => ({ id: p.id, name: p.name, module: modules.get(p.id) }))
    .filter((p): p is { id: string; name: string; module: SourcePlugin } => !!p.module)
}

/**
 * 只改持久化状态与内存模块表。启用后的模块恢复交给 reloadPlugin()，
 * 由调用方 await，避免「开关刚打开就发搜索、模块还没恢复」拿到空结果。
 */
export function setPluginEnabled(id: string, enabled: boolean): StoredPlugin[] {
  const list = readStore()
  const p = list.find((x) => x.id === id)
  if (!p) return list
  p.enabled = enabled
  if (!enabled) modules.delete(id)
  writeStore(list)
  return list
}

/** 重新求值单个插件并更新其 status；可 await。 */
export async function reloadPlugin(id: string): Promise<void> {
  const p = readStore().find((x) => x.id === id)
  if (!p) return
  try {
    const ns = mergeDefault(await evaluate(p.code))
    const module = validate(ns)
    modules.set(p.id, module)
    const list = readStore()
    const target = list.find((x) => x.id === p.id)
    if (target) {
      target.status = 'ok'
      target.error = undefined
      writeStore(list)
    }
  } catch (e) {
    const list = readStore()
    const target = list.find((x) => x.id === p.id)
    if (target) {
      target.status = 'error'
      target.error = toMessage(e)
      writeStore(list)
    }
  }
}

export function removePlugin(id: string): StoredPlugin[] {
  modules.delete(id)
  const list = readStore().filter((p) => p.id !== id)
  writeStore(list)
  return list
}

/** 开发/测试辅助：清空全部插件记录。 */
export function clearPlugins(): void {
  modules.clear()
  writeStore([])
}
