export type ViewId =
  | 'home'
  | 'library'
  | 'now-playing'
  | 'search'
  | 'charts'
  | 'downloads'
  | 'plugins'
  | 'favorites'
  | 'playlists'

export type PlayMode = 'sequence' | 'repeat-one' | 'shuffle'
export type Theme = 'dark' | 'light'

/** 统一的曲目模型：本地文件与（Phase 2 的）插件音源共用。 */
export interface Track {
  id: string
  title: string
  artist: string
  album: string
  /** 秒，未知为 0（由 loadedmetadata 回填到 UI，不写回模型） */
  duration: number
  size: number
  /** 磁盘绝对路径；浏览器模式下为 webkitRelativePath */
  path: string
  fileName: string
  ext: string
  /** 仅浏览器模式持有，用于创建 Blob URL */
  file?: File
  /** 用于确定性生成封面配色 */
  coverSeed: string
  addedAt: number
  source: 'local' | 'plugin'
  pluginId?: string
  /** 在线曲目的直链。存在时 resolveMediaUrl 直接返回它，跳过本地读盘（Phase 2） */
  mediaUrl?: string
  /** 插件返回的原始歌曲对象，供 getLyrics / 下载使用（Phase 2） */
  pluginSong?: PluginSong
  /** 插件返回的封面 URL；为空时回落生成式封面 */
  cover?: string
}

export interface ScannedFile {
  path: string
  name: string
  size: number
  modified: number
  file?: File
}

export interface ScanResult {
  files: ScannedFile[]
  label: string
  folderPath: string
  truncated: boolean
}

export interface LyricLine {
  time: number
  text: string
}

export interface ChartInfo {
  id: string
  name: string
  subtitle: string
  icon: 'flame' | 'sparkles' | 'trending'
  gradient: string
}

export interface Notice {
  id: number
  text: string
  kind: 'success' | 'info' | 'error'
}

/* ------------------------------------------------------------------ *
 * Phase 2 音源插件契约（类型先行，加载逻辑在 Phase 2 实现）
 * 完整说明见 docs/PLUGIN_SPEC.md
 * ------------------------------------------------------------------ */

export interface PluginSong {
  id: string
  title: string
  artist: string
  album?: string
  duration?: number
  cover?: string
}

export interface MediaSource {
  url: string
  headers?: Record<string, string>
  mimeType?: string
}

export interface LyricsResult {
  /** LRC 文本，或纯文本歌词 */
  lrc?: string
  plain?: string
}

export interface SourcePlugin {
  meta: {
    id: string
    name: string
    version: string
    description?: string
  }
  /** 全局搜索 */
  search(keyword: string): Promise<PluginSong[]>
  /** 把搜索结果解析成可播放的媒体地址 */
  getMediaSource(song: PluginSong): Promise<MediaSource>
  /** 在线歌词（可选，必须自行设置超时） */
  getLyrics?(song: PluginSong): Promise<LyricsResult>
  /** 榜单前 20 首（可选） */
  getChart?(chartId: string): Promise<PluginSong[]>
}

/* ------------------------------------------------------------------ *
 * Phase 2 运行时数据结构
 * ------------------------------------------------------------------ */

/** 持久化在 localStorage 的插件记录。module 不持久化，启动时由 code 重新求值。 */
export interface StoredPlugin {
  id: string
  name: string
  version: string
  description?: string
  /** 展示用来源：URL 或本地文件名 */
  origin: string
  /** 插件源码文本，用于重启后重建 ESM 模块 */
  code: string
  enabled: boolean
  /** 求值/校验是否成功；失败时仍保留记录以便用户查看与删除 */
  status: 'ok' | 'error'
  error?: string
  capabilities: {
    search: boolean
    getMediaSource: boolean
    getLyrics: boolean
    getChart: boolean
  }
  addedAt: number
}

/** 归一化后的在线歌曲，附带来源插件信息 */
export interface OnlineSong extends PluginSong {
  pluginId: string
  pluginName: string
  /** 去重键：`${pluginId}:${id}` */
  key: string
}

export interface PluginCallError {
  pluginId: string
  pluginName: string
  message: string
}

export interface OnlineSearchState {
  query: string
  songs: OnlineSong[]
  loading: boolean
  errors: PluginCallError[]
  /** 参与了本次搜索的插件名 */
  sources: string[]
}

export interface ChartData {
  chartId: string
  songs: OnlineSong[]
  loading: boolean
  errors: PluginCallError[]
  sources: string[]
}

export type DownloadStatus =
  | 'queued'
  | 'resolving'
  | 'downloading'
  | 'done'
  | 'error'
  | 'canceled'

export interface DownloadTask {
  id: string
  song: PluginSong
  pluginId: string
  pluginName: string
  fileName: string
  status: DownloadStatus
  /** 0 ~ 1 */
  progress: number
  received: number
  total: number
  error?: string
  /** Tauri 模式写入的磁盘路径；浏览器模式为空 */
  savedPath?: string
  /** 完成后登记进曲库的 Track id */
  trackId?: string
  /** 浏览器模式下生成的 Blob URL，用于「另存到磁盘」 */
  blobUrl?: string
  addedAt: number
}

/* ------------------------------------------------------------------ *
 * Phase 4 · 播放队列与均衡器
 * ------------------------------------------------------------------ */

/**
 * 队列项统一模型。
 * - kind='track'：曲目已在曲库中（本地文件，或已播放/已下载的在线曲目）
 * - kind='online'：尚未入库的在线歌曲，播放时再由 playOnline 解析直链并入曲库
 */
export interface QueueItem {
  id: string
  kind: 'track' | 'online'
  trackId?: string
  song?: OnlineSong
  title: string
  artist: string
  album?: string
  cover?: string
  coverSeed: string
  addedAt: number
}

/** 均衡器状态。gains 与 EQ_BANDS 一一对应，单位 dB（-12 ~ +12）。 */
export interface EqState {
  enabled: boolean
  gains: number[]
  /** 当前预设 id；'custom' 表示手动调整过，也可能指向自定义预设 id */
  preset: string
}

/** 用户保存的自定义均衡器预设（Phase 5） */
export interface CustomEqPreset {
  id: string
  name: string
  gains: number[]
  createdAt: number
}

/* ------------------------------------------------------------------ *
 * Phase 6 · 收藏与歌单
 * ------------------------------------------------------------------ */

/**
 * 可序列化的歌曲引用：收藏与歌单里存的是引用而非完整 Track（避免把 File /
 * Blob URL 写进 localStorage）。播放时按 kind 分流回 track / online 链路。
 */
export interface SongRef {
  /** 与 Track.id 或在线曲目 id 一致（local:xxx / plugin:xxx） */
  id: string
  kind: 'local' | 'online'
  title: string
  artist: string
  album?: string
  cover?: string
  coverSeed: string
  /** 在线歌曲：存下完整对象，播放时交给 playOnline 重新解析直链 */
  online?: OnlineSong
  addedAt: number
}

/** 自建歌单 */
export interface Playlist {
  id: string
  name: string
  description?: string
  songs: SongRef[]
  createdAt: number
  updatedAt: number
}

/* ------------------------------------------------------------------ *
 * Phase 7 · 歌单导入导出
 * ------------------------------------------------------------------ */

/**
 * 版本化备份文件：收藏 + 自建歌单 + 自定义 EQ 预设。
 * 只含可序列化数据，不含本地文件句柄 / Blob URL，可在任意设备间迁移。
 * version 便于将来格式演进时做兼容读取。
 */
export interface BackupPayload {
  /** 应用标识，导入时校验，避免误导入其他 JSON */
  app: 'cadence'
  format: 'playlists'
  version: 1
  exportedAt: number
  data: {
    favorites: SongRef[]
    playlists: Playlist[]
    customEqPresets: CustomEqPreset[]
  }
}

/** parseBackup 的返回：既给出规整后的数据，也给出可供预览的统计。 */
export interface BackupPreview {
  favorites: number
  playlists: number
  songs: number
  customEqPresets: number
  playlistNames: string[]
  exportedAt: number
  payload: BackupPayload
}

/** 导入冲突策略 */
export type ImportMode = 'merge' | 'replace'
