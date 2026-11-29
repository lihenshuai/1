import { defaultEq, normalizeGains } from '../audio/eq'
import type { CustomEqPreset, EqState, OnlineSong, PlayMode, Playlist, SongRef, Theme } from '../types'

const KEY = {
  theme: 'cadence.theme',
  volume: 'cadence.volume',
  playMode: 'cadence.playMode',
  folder: 'cadence.lastFolder',
  downloadDir: 'cadence.downloadDir',
  eq: 'cadence.eq',
  customEqPresets: 'cadence.customEqPresets',
  favorites: 'cadence.favorites',
  playlists: 'cadence.playlists',
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    /* 隐私模式或配额不足时静默降级 */
  }
}

export function loadTheme(): Theme {
  return read(KEY.theme) === 'light' ? 'light' : 'dark'
}
export function saveTheme(t: Theme): void {
  write(KEY.theme, t)
}
export function applyTheme(t: Theme): void {
  document.documentElement.dataset.theme = t
  document.documentElement.style.colorScheme = t
}

export function loadVolume(): number {
  const raw = read(KEY.volume)
  // Number(null) === 0，必须显式判空，否则首次启动会被静音
  if (raw === null || raw === '') return 0.8
  const v = Number(raw)
  return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0.8
}
export function saveVolume(v: number): void {
  write(KEY.volume, String(v))
}

export function loadPlayMode(): PlayMode {
  const v = read(KEY.playMode)
  return v === 'repeat-one' || v === 'shuffle' || v === 'sequence' ? v : 'sequence'
}
export function savePlayMode(v: PlayMode): void {
  write(KEY.playMode, v)
}

export function loadLastFolder(): string {
  return read(KEY.folder) ?? ''
}
export function saveLastFolder(v: string): void {
  write(KEY.folder, v)
}

export function loadDownloadDir(): string {
  return read(KEY.downloadDir) ?? ''
}
export function saveDownloadDir(v: string): void {
  write(KEY.downloadDir, v)
}

/* ---------------- Phase 4 · 均衡器持久化 ---------------- */

const PRESET_IDS = ['flat', 'pop', 'rock', 'classical', 'electronic', 'vocal', 'bass', 'custom']

/**
 * 读取持久化的 EQ 设置。任何脏数据（长度不对、NaN、未知预设）都在此规整，
 * 保证 store 与 engine 拿到的永远是合法状态。
 */
export function loadEq(): EqState {
  const raw = read(KEY.eq)
  if (!raw) return defaultEq()
  try {
    const obj = JSON.parse(raw) as Partial<EqState> | null
    if (!obj || typeof obj !== 'object') return defaultEq()
    const gains = normalizeGains(obj.gains)
    const preset =
      typeof obj.preset === 'string' && (PRESET_IDS.includes(obj.preset) || obj.preset.startsWith('custom:'))
        ? obj.preset
        : 'custom'
    return {
      enabled: obj.enabled === true,
      gains,
      preset,
    }
  } catch {
    return defaultEq()
  }
}
export function saveEq(eq: EqState): void {
  write(KEY.eq, JSON.stringify(eq))
}

/* ---------------- Phase 5 · 自定义 EQ 预设持久化 ---------------- */

/** 规整自定义预设，任何脏数据（非数组、长度不对、名称非法）都在此过滤。 */
export function normalizeCustomEqPresets(input: unknown): CustomEqPreset[] {
  if (!Array.isArray(input)) return []
  return input
    .filter((p): p is CustomEqPreset =>
      !!p && typeof p === 'object' && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.gains),
    )
    .slice(0, 50) // 防止异常数据撑爆
    .map((p) => ({
      id: p.id,
      name: p.name.trim().slice(0, 24) || '未命名',
      gains: normalizeGains(p.gains),
      createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
    }))
}

/** 读取自定义预设 */
export function loadCustomEqPresets(): CustomEqPreset[] {
  const raw = read(KEY.customEqPresets)
  if (!raw) return []
  try {
    return normalizeCustomEqPresets(JSON.parse(raw))
  } catch {
    return []
  }
}

export function saveCustomEqPresets(list: CustomEqPreset[]): void {
  write(KEY.customEqPresets, JSON.stringify(list))
}

/** 生成一个不易冲突的预设 id */
export function makeCustomEqId(): string {
  return `custom:${Date.now().toString(36)}:${Math.floor(Math.random() * 1e6).toString(36)}`
}

/** 供 loadEq 校验：自定义预设 id 也视为合法 preset 值 */
export function isCustomPresetId(id: string): boolean {
  return id.startsWith('custom:')
}

/* ---------------- Phase 6 · 收藏与歌单持久化 ---------------- */

/** 把任意脏数据规整成合法 SongRef；字段不全则丢弃。 */
export function normalizeSongRef(input: unknown): SongRef | null {
  if (!input || typeof input !== 'object') return null
  const p = input as Record<string, unknown>
  if (typeof p.id !== 'string' || !p.id) return null
  if (p.kind !== 'local' && p.kind !== 'online') return null
  if (typeof p.title !== 'string') return null
  const online =
    p.kind === 'online' && p.online && typeof p.online === 'object'
      ? normalizeOnlineSong(p.online)
      : undefined
  return {
    id: p.id,
    kind: p.kind,
    title: p.title,
    artist: typeof p.artist === 'string' ? p.artist : '未知艺术家',
    album: typeof p.album === 'string' ? p.album : undefined,
    cover: typeof p.cover === 'string' ? p.cover : undefined,
    coverSeed: typeof p.coverSeed === 'string' && p.coverSeed ? p.coverSeed : p.id,
    online,
    addedAt: typeof p.addedAt === 'number' ? p.addedAt : Date.now(),
  }
}

/** 在线歌曲的归一化（只保留播放所需字段） */
function normalizeOnlineSong(input: unknown): OnlineSong | undefined {
  if (!input || typeof input !== 'object') return undefined
  const s = input as Record<string, unknown>
  if (typeof s.id !== 'string' || typeof s.key !== 'string' || typeof s.pluginId !== 'string') return undefined
  return {
    id: s.id,
    key: s.key,
    title: typeof s.title === 'string' ? s.title : '',
    artist: typeof s.artist === 'string' ? s.artist : '未知艺术家',
    album: typeof s.album === 'string' ? s.album : undefined,
    duration: typeof s.duration === 'number' ? s.duration : undefined,
    cover: typeof s.cover === 'string' ? s.cover : undefined,
    pluginId: s.pluginId,
    pluginName: typeof s.pluginName === 'string' ? s.pluginName : '',
  }
}

export function normalizeSongRefs(input: unknown): SongRef[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<string>()
  const out: SongRef[] = []
  for (const raw of input.slice(0, 5000)) {
    const ref = normalizeSongRef(raw)
    if (ref && !seen.has(ref.id)) {
      seen.add(ref.id)
      out.push(ref)
    }
  }
  return out
}

export function loadFavorites(): SongRef[] {
  const raw = read(KEY.favorites)
  if (!raw) return []
  try {
    return normalizeSongRefs(JSON.parse(raw))
  } catch {
    return []
  }
}
export function saveFavorites(list: SongRef[]): void {
  write(KEY.favorites, JSON.stringify(list))
}

/** 把任意脏数据规整成合法歌单数组，导入文件与本地读取共用同一套规则。 */
export function normalizePlaylists(input: unknown): Playlist[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<string>()
  const out: Playlist[] = []
  for (const [i, raw] of (input as unknown[]).slice(0, 200).entries()) {
    const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    let id = typeof p.id === 'string' && p.id ? p.id : `pl:restored:${i}`
    if (seen.has(id)) id = `pl:restored:${i}:${Math.random().toString(36).slice(2, 7)}`
    seen.add(id)
    out.push({
      id,
      name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 40) : '未命名歌单',
      description: typeof p.description === 'string' ? p.description.slice(0, 120) : undefined,
      songs: normalizeSongRefs(p.songs),
      createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
      updatedAt: typeof p.updatedAt === 'number' ? p.updatedAt : Date.now(),
    })
  }
  return out
}

export function loadPlaylists(): Playlist[] {
  const raw = read(KEY.playlists)
  if (!raw) return []
  try {
    return normalizePlaylists(JSON.parse(raw))
  } catch {
    return []
  }
}
export function savePlaylists(list: Playlist[]): void {
  write(KEY.playlists, JSON.stringify(list))
}

/** 生成一个不易冲突的歌单 id */
export function makePlaylistId(): string {
  return `pl:${Date.now().toString(36)}:${Math.floor(Math.random() * 1e6).toString(36)}`
}
