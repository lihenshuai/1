import { create } from 'zustand'
import { engine } from '../audio/engine'
import {
  applyTheme,
  loadCustomEqPresets,
  loadDownloadDir,
  loadEq,
  loadFavorites,
  loadLastFolder,
  loadPlayMode,
  loadPlaylists,
  loadTheme,
  loadVolume,
  makeCustomEqId,
  makePlaylistId,
  saveCustomEqPresets,
  saveFavorites,
  savePlaylists,
  saveDownloadDir,
  saveEq,
  saveLastFolder,
  savePlayMode,
  saveTheme,
  saveVolume,
} from '../lib/persist'
import { buildBackup } from '../lib/backup'
import { clampGain, EQ_FLAT, EQ_PRESETS } from '../audio/eq'
import { clearCoverCache, clearMetaCache, getEmbeddedMeta } from '../lib/id3'
import { errorMessage, makeTrack, parseLrc } from '../lib/metadata'
import { downloadFileName, extFromMime, fetchBytesWithProgress } from '../lib/downloader'
import {
  chooseDownloadDir as pickDownloadDir,
  clearMedia,
  keepMedia,
  pickFolder,
  readLyrics,
  resolveMediaUrl,
  saveDownloadedFile,
} from '../platform'
import { fetchLyrics, getChartAll, resolveMedia, searchAll } from '../plugins/call'
import {
  activePlugins,
  hydratePlugins,
  installFromFile,
  installFromUrl,
  listPlugins,
  reloadPlugin,
  removePlugin as registryRemovePlugin,
  setPluginEnabled,
} from '../plugins/registry'
import type {
  BackupPayload,
  ChartData,
  CustomEqPreset,
  DownloadTask,
  EqState,
  ImportMode,
  LyricLine,
  Notice,
  OnlineSearchState,
  OnlineSong,
  Playlist,
  PlayMode,
  PluginSong,
  QueueItem,
  SongRef,
  StoredPlugin,
  Theme,
  Track,
  ViewId,
} from '../types'

interface PlayerState {
  tracks: Track[]
  currentId: string | null
  isPlaying: boolean
  buffering: boolean
  playMode: PlayMode
  volume: number
  muted: boolean
  progress: number
  duration: number
  theme: Theme
  view: ViewId
  previousView: ViewId
  searchQuery: string
  folderLabel: string
  folderPath: string
  scanning: boolean
  lyrics: LyricLine[]
  lyricsStatus: 'idle' | 'loading' | 'local' | 'online' | 'none'
  selectedChart: string
  notice: Notice | null

  /* ---- Phase 2 状态 ---- */
  plugins: StoredPlugin[]
  online: OnlineSearchState
  charts: Record<string, ChartData>
  downloads: DownloadTask[]
  downloadDir: string

  /* ---- Phase 4 状态 ---- */
  /** 显式的「接下来播放」队列；优先于曲库顺序被 next() 消费 */
  queue: QueueItem[]
  /** 最近播放（最多 60 条），用于队列抽屉展示与回看 */
  history: QueueItem[]
  queueOpen: boolean
  eqOpen: boolean
  /** 导入导出对话框开关（Phase 7） */
  importOpen: boolean
  eq: EqState
  /** 用户保存的自定义均衡器预设 */
  customEqPresets: CustomEqPreset[]

  /* ---- Phase 6 状态 ---- */
  /** 收藏的歌曲引用（持久化） */
  favorites: SongRef[]
  /** 自建歌单（持久化） */
  playlists: Playlist[]
  /** 当前打开的歌单 id（仅 UI 导航态，不持久化） */
  activePlaylistId: string | null

  setTheme: (t: Theme) => void
  toggleTheme: () => void
  setView: (v: ViewId) => void
  setSearchQuery: (q: string) => void
  selectChart: (id: string, view?: ViewId) => void
  scanFolder: () => Promise<void>
  clearLibrary: () => void
  playTrack: (id: string) => Promise<void>
  toggle: () => void
  next: (fromEnded?: boolean) => void
  prev: () => void
  seek: (seconds: number) => void
  setVolume: (v: number) => void
  toggleMute: () => void
  cyclePlayMode: () => void
  setProgress: (v: number) => void
  setDuration: (v: number) => void
  setPlaying: (v: boolean) => void
  setBuffering: (v: boolean) => void
  showNotice: (text: string, kind?: Notice['kind']) => void
  dismissNotice: () => void

  /* ---- Phase 2 actions ---- */
  initPlugins: () => Promise<void>
  refreshPlugins: () => void
  importPluginUrl: (url: string) => Promise<boolean>
  importPluginFile: (file: File) => Promise<boolean>
  importDemoPlugin: () => Promise<boolean>
  togglePlugin: (id: string) => Promise<void>
  removePlugin: (id: string) => void
  runOnlineSearch: (query: string) => Promise<void>
  playOnline: (song: OnlineSong) => Promise<void>
  addDownload: (song: OnlineSong) => void
  loadChart: (chartId: string, force?: boolean) => Promise<void>
  retryDownload: (id: string) => void
  cancelDownload: (id: string) => void
  removeDownload: (id: string) => void
  clearFinished: () => void
  setDownloadDir: (dir: string) => void
  chooseDownloadDir: () => Promise<void>

  /* ---- Phase 4 actions ---- */
  /** 把本地曲目或在线歌曲加入队列；mode='next' 插到队首 */
  addToQueue: (source: Track | OnlineSong, mode?: 'next' | 'later') => void
  playQueueItem: (id: string) => void
  removeQueueItem: (id: string) => void
  moveQueueItem: (id: string, dir: -1 | 1) => void
  /** 拖拽排序：把 from 位置的项目移动到 to 位置 */
  moveQueueItemTo: (from: number, to: number) => void
  clearQueue: () => void
  toggleQueue: () => void
  closePanels: () => void
  toggleImport: () => void
  closeImport: () => void
  toggleEq: () => void
  setEqEnabled: (enabled: boolean) => void
  setEqBand: (index: number, gain: number) => void
  applyEqPreset: (presetId: string) => void
  resetEq: () => void
  saveCustomEq: (name: string) => void
  applyCustomEq: (id: string) => void
  deleteCustomEq: (id: string) => void

  /* ---- Phase 6 actions ---- */
  /** 切换收藏：本地曲目或在线歌曲 */
  toggleFavorite: (source: Track | OnlineSong) => void
  /** 按 id 直接移除收藏（不依赖当前曲库是否加载） */
  removeFavorite: (id: string) => void
  isFavorite: (id: string) => boolean
  /** 播放单条歌曲引用 */
  playSongRef: (ref: SongRef) => void
  /** 整单播放：把歌单/收藏里的歌曲依次塞进队列并从头播放 */
  playSongList: (refs: SongRef[]) => void
  createPlaylist: (name: string) => string
  renamePlaylist: (id: string, name: string) => void
  deletePlaylist: (id: string) => void
  openPlaylist: (id: string | null) => void
  addToPlaylist: (playlistId: string, source: Track | OnlineSong) => void
  removeFromPlaylist: (playlistId: string, songId: string) => void

  /* ---- Phase 7 actions ---- */
  /** 构造当前收藏/歌单/预设的备份快照（供导出） */
  exportBackup: () => BackupPayload
  /**
   * 导入备份。merge：按 id 去重合并，冲突项以导入为准；replace：整体替换。
   * 返回实际落库的收藏/歌单/预设数量。
   */
  importBackup: (payload: BackupPayload, mode: ImportMode) => {
    favorites: number
    playlists: number
    customEqPresets: number
  }
}

/** 元数据回填的竞态序号：重新扫描后旧的回填结果作废 */
let enrichSeq = 0

/** 当前曲 + 前后各一首，用于保留 Blob URL 缓存 */
function neighborIds(tracks: Track[], id: string | null): string[] {
  if (!id || !tracks.length) return []
  const i = tracks.findIndex((t) => t.id === id)
  if (i < 0) return []
  const n = tracks.length
  return [tracks[(i - 1 + n) % n].id, id, tracks[(i + 1) % n].id]
}

/* ---------------- 在线曲目 / 歌词辅助 ---------------- */

function toPluginSong(s: OnlineSong): PluginSong {
  return {
    id: s.id,
    title: s.title,
    artist: s.artist,
    album: s.album,
    duration: s.duration,
    cover: s.cover,
  }
}

function makeOnlineTrack(song: OnlineSong, mediaUrl: string): Track {
  return {
    id: `plugin:${song.key}`,
    title: song.title,
    artist: song.artist,
    album: song.album || '在线音源',
    duration: song.duration || 0,
    size: 0,
    path: '',
    fileName: `${song.artist} - ${song.title}`,
    ext: 'ONLINE',
    coverSeed: `${song.title}|${song.artist}`,
    addedAt: Date.now(),
    source: 'plugin',
    pluginId: song.pluginId,
    pluginSong: toPluginSong(song),
    mediaUrl,
    cover: song.cover,
  }
}

function plainLyrics(text: string): LyricLine[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => ({ time: i * 4, text: line }))
}

function emptyOnline(query = ''): OnlineSearchState {
  return { query, songs: [], loading: false, errors: [], sources: [] }
}

/* ---------------- Phase 4 · 队列项构造 ---------------- */

const HISTORY_LIMIT = 60

function isOnlineSong(x: Track | OnlineSong): x is OnlineSong {
  return 'key' in x && 'pluginId' in x
}

function trackToItem(t: Track): QueueItem {
  return {
    id: t.id,
    kind: 'track',
    trackId: t.id,
    title: t.title,
    artist: t.artist,
    album: t.album,
    cover: t.cover,
    coverSeed: t.coverSeed,
    addedAt: Date.now(),
  }
}

function songToItem(s: OnlineSong): QueueItem {
  return {
    id: `plugin:${s.key}`,
    kind: 'online',
    song: s,
    title: s.title,
    artist: s.artist,
    album: s.album,
    cover: s.cover,
    coverSeed: `${s.title}|${s.artist}`,
    addedAt: Date.now(),
  }
}

function itemFrom(source: Track | OnlineSong): QueueItem {
  return isOnlineSong(source) ? songToItem(source) : trackToItem(source)
}

/* ---------------- Phase 6 · 歌曲引用构造 ---------------- */

function refFrom(source: Track | OnlineSong): SongRef {
  if (isOnlineSong(source)) {
    return {
      id: `plugin:${source.key}`,
      kind: 'online',
      title: source.title,
      artist: source.artist,
      album: source.album,
      cover: source.cover,
      coverSeed: `${source.title}|${source.artist}`,
      online: source,
      addedAt: Date.now(),
    }
  }
  return {
    id: source.id,
    kind: 'local',
    title: source.title,
    artist: source.artist,
    album: source.album,
    cover: source.cover,
    coverSeed: source.coverSeed,
    addedAt: Date.now(),
  }
}

/** 播放一个歌曲引用：在线项走 playOnline，本地项若仍在曲库则 playTrack */
function playRef(ref: SongRef): void {
  const s = usePlayerStore.getState()
  if (ref.kind === 'online' && ref.online) {
    void s.playOnline(ref.online)
  } else if (ref.kind === 'local') {
    if (s.tracks.some((t) => t.id === ref.id)) void s.playTrack(ref.id)
    else s.showNotice(`《${ref.title}》已不在当前曲库，请重新扫描文件夹`, 'info')
  }
}

/* ---------------- 并发/取消控制（模块级，不进 state） ---------------- */
const downloadAborts = new Map<string, AbortController>()
const runningDownloads = new Set<string>()
let searchSeq = 0
const chartSeq = new Map<string, number>()

export const usePlayerStore = create<PlayerState>((set, get) => {
  /** 局部更新一个下载任务 */
  const patchTask = (id: string, patch: Partial<DownloadTask>) => {
    set({ downloads: get().downloads.map((t) => (t.id === id ? { ...t, ...patch } : t)) })
  }

  /** 插件变化后清空派生的搜索/榜单缓存，让新插件立刻生效 */
  const invalidate = () => {
    searchSeq += 1
    chartSeq.clear()
    set({ online: emptyOnline(), charts: {} })
  }

  /** 把刚离开的曲目记入最近播放（去重、限长 60 条） */
  const pushHistory = (trackId: string | null) => {
    if (!trackId) return
    const t = get().tracks.find((x) => x.id === trackId)
    if (!t) return
    const list = get().history
    if (list[list.length - 1]?.trackId === trackId) return
    const item: QueueItem = {
      ...trackToItem(t),
      id: `h:${Date.now()}:${Math.floor(Math.random() * 1e6)}`,
    }
    set({ history: [...list, item].slice(-HISTORY_LIMIT) })
  }

  /** 同步 EQ 到音频引擎并持久化 */
  const commitEq = (eq: EqState) => {
    engine.setEq(eq.enabled, eq.gains)
    saveEq(eq)
    set({ eq })
  }

  /**
   * 扫描完成后异步回填本地 MP3 的 ID3 文本元数据（标题/艺术家/专辑）。
   * 逐首解析、逐批 set，不阻塞扫描；重新扫描会递增序号让旧回填作废。
   */
  const enrichMetadata = (scanned: Track[]) => {
    const seq = ++enrichSeq
    const local = scanned.filter((t) => t.source === 'local' && t.ext.toLowerCase() === 'mp3')
    if (!local.length) return
    void (async () => {
      let patched = 0
      for (const t of local) {
        if (seq !== enrichSeq) return
        const meta = await getEmbeddedMeta(t)
        if (seq !== enrichSeq) return
        const title = meta.title || undefined
        const artist = meta.artist || undefined
        const album = meta.album || undefined
        if (!title && !artist && !album) continue
        const finalTitle = title ?? t.title
        const finalArtist = artist ?? t.artist
        set({
          tracks: get().tracks.map((x) =>
            x.id === t.id
              ? {
                  ...x,
                  title: finalTitle,
                  artist: finalArtist,
                  album: album ?? x.album,
                  coverSeed: `${finalTitle}|${finalArtist}`,
                }
              : x,
          ),
        })
        patched += 1
      }
      if (patched && seq === enrichSeq) {
        get().showNotice(`已从内嵌标签补全 ${patched} 首歌曲信息`, 'success')
      }
    })()
  }

  /** 播放一个队列项（调用方负责先从 queue 中移除） */
  const startQueueItem = (item: QueueItem) => {
    if (item.kind === 'track' && item.trackId) void get().playTrack(item.trackId)
    else if (item.kind === 'online' && item.song) void get().playOnline(item.song)
  }

  /** 真正执行一个下载任务（解析 → 抓取 → 落盘 → 入库） */
  const runDownload = async (id: string): Promise<void> => {
    if (runningDownloads.has(id)) return
    const task = get().downloads.find((t) => t.id === id)
    if (!task) return

    runningDownloads.add(id)
    const ctrl = new AbortController()
    downloadAborts.set(id, ctrl)
    try {
      patchTask(id, { status: 'resolving', progress: 0, error: undefined })

      // 1. 解析直链（8 秒超时封装在 call.ts）
      const media = await resolveMedia(task.pluginId, task.song)
      if (ctrl.signal.aborted) return

      // 2. 逐块抓取，回报真实字节进度
      patchTask(id, { status: 'downloading' })
      const { bytes, mime } = await fetchBytesWithProgress(
        media.url,
        media.headers,
        (received, total) => {
          if (ctrl.signal.aborted) return
          patchTask(id, {
            status: 'downloading',
            received,
            total,
            progress: total > 0 ? Math.min(1, received / total) : Math.min(0.92, received / (2 * 1024 * 1024)),
          })
        },
        ctrl.signal,
      )
      if (ctrl.signal.aborted) return
      if (!bytes.length) throw new Error('下载内容为空')

      // 3. 落盘（Tauri 写文件 / 浏览器返回空路径）
      const ext = extFromMime(mime, media.url)
      const fileName = downloadFileName(task.song.title, task.song.artist, ext)
      const savedPath = await saveDownloadedFile(bytes, fileName, get().downloadDir)
      if (ctrl.signal.aborted) return

      // 4. 构造 Track 并入曲库
      const buffer = new ArrayBuffer(bytes.length)
      new Uint8Array(buffer).set(bytes)
      let track: Track
      let blobUrl: string | undefined
      if (savedPath) {
        track = makeTrack({
          path: savedPath,
          name: fileName,
          size: bytes.length,
          modified: Math.floor(Date.now() / 1000),
        })
      } else {
        const file = new File([buffer], fileName, { type: mime || 'audio/mpeg' })
        blobUrl = URL.createObjectURL(file)
        track = makeTrack({
          path: fileName,
          name: fileName,
          size: bytes.length,
          modified: Math.floor(Date.now() / 1000),
          file,
        })
      }
      const tracks = get().tracks
      if (!tracks.some((t) => t.id === track.id)) {
        set({ tracks: [...tracks, track] })
      }

      patchTask(id, {
        status: 'done',
        progress: 1,
        received: bytes.length,
        total: bytes.length || bytes.length,
        fileName,
        savedPath: savedPath || undefined,
        trackId: track.id,
        blobUrl,
        error: undefined,
      })
      get().showNotice(`《${task.song.title}》下载完成，已加入曲库`, 'success')
    } catch (e) {
      if (ctrl.signal.aborted) return
      patchTask(id, { status: 'error', error: errorMessage(e) })
      get().showNotice(`《${task.song.title}》下载失败：${errorMessage(e)}`, 'error')
    } finally {
      runningDownloads.delete(id)
      downloadAborts.delete(id)
    }
  }

  return {
    tracks: [],
    currentId: null,
    isPlaying: false,
    buffering: false,
    playMode: loadPlayMode(),
    volume: loadVolume(),
    muted: false,
    progress: 0,
    duration: 0,
    theme: loadTheme(),
    view: 'home',
    previousView: 'home',
    searchQuery: '',
    folderLabel: '',
    folderPath: loadLastFolder(),
    scanning: false,
    lyrics: [],
    lyricsStatus: 'idle',
    selectedChart: 'hot',
    notice: null,
    plugins: [],
    online: emptyOnline(),
    charts: {},
    downloads: [],
    downloadDir: loadDownloadDir(),
    queue: [],
    history: [],
    queueOpen: false,
    eqOpen: false,
    importOpen: false,
    eq: loadEq(),
    customEqPresets: loadCustomEqPresets(),
    favorites: loadFavorites(),
    playlists: loadPlaylists(),
    activePlaylistId: null,

    setTheme: (theme) => {
      applyTheme(theme)
      saveTheme(theme)
      set({ theme })
    },
    toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),

    // 任何导航都收起浮层（即使点的是当前页，view 值不变也要收）
    setView: (view) => set({ view, queueOpen: false, eqOpen: false, importOpen: false, activePlaylistId: null }),
    setSearchQuery: (q) => {
      const s = get()
      if (q.trim()) {
        set({
          searchQuery: q,
          view: 'search',
          previousView: s.view === 'search' ? s.previousView : s.view,
        })
      } else {
        set({ searchQuery: '', view: s.previousView === 'search' ? 'home' : s.previousView })
      }
    },
    selectChart: (selectedChart, view = 'charts') => set({ selectedChart, view }),

    scanFolder: async () => {
      if (get().scanning) return
      set({ scanning: true })
      try {
        const result = await pickFolder()
        if (!result) {
          set({ scanning: false })
          return
        }
        const tracks = result.files.map(makeTrack)
        const valid = new Set(tracks.map((t) => t.id))
        engine.stop()
        clearMedia()
        clearCoverCache()
        clearMetaCache()
        saveLastFolder(result.folderPath)
        set({
          tracks,
          currentId: null,
          isPlaying: false,
          progress: 0,
          duration: 0,
          lyrics: [],
          lyricsStatus: 'idle',
          folderLabel: result.label,
          folderPath: result.folderPath,
          scanning: false,
          // 重新扫描后剔除已失效的本地队列/历史项，在线项保留
          queue: get().queue.filter((q) => q.kind === 'online' || (!!q.trackId && valid.has(q.trackId))),
          history: get().history.filter((h) => !!h.trackId && valid.has(h.trackId)),
        })
        get().showNotice(
          tracks.length
            ? `已扫描 ${tracks.length} 首歌曲${result.truncated ? '（已达上限 5000 首）' : ''}`
            : '该文件夹里没有找到受支持的音频文件',
          tracks.length ? 'success' : 'info',
        )
        // ID3 文本元数据异步回填，不阻塞曲库出现
        enrichMetadata(tracks)
      } catch (e) {
        set({ scanning: false })
        get().showNotice(`扫描失败：${errorMessage(e)}`, 'error')
      }
    },

    clearLibrary: () => {
      engine.stop()
      clearMedia()
      clearCoverCache()
      clearMetaCache()
      enrichSeq += 1
      set({
        tracks: [],
        currentId: null,
        isPlaying: false,
        progress: 0,
        duration: 0,
        lyrics: [],
        folderLabel: '',
        notice: null,
        queue: [],
        history: [],
      })
    },

    playTrack: async (id) => {
      const track = get().tracks.find((t) => t.id === id)
      if (!track) return
      const prevId = get().currentId
      if (prevId && prevId !== id) pushHistory(prevId)
      set({
        currentId: id,
        progress: 0,
        duration: 0,
        buffering: true,
        lyrics: [],
        lyricsStatus: 'loading',
      })
      try {
        const url = await resolveMediaUrl(track)
        if (get().currentId !== id) return
        engine.load(url)
        await engine.play()
        if (get().currentId !== id) return
        // 队列里接下来的本地曲目也纳入缓存白名单，避免切到它时 Blob URL 已被回收
        const queuedIds = get().queue
          .filter((q) => q.kind === 'track' && q.trackId)
          .slice(0, 3)
          .map((q) => q.trackId as string)
        keepMedia([...neighborIds(get().tracks, id), ...queuedIds])
        set({ buffering: false })
      } catch (e) {
        if (get().currentId !== id) return
        set({ isPlaying: false, buffering: false, lyricsStatus: 'none' })
        get().showNotice(`无法播放《${track.title}》：${errorMessage(e)}`, 'error')
        return
      }

      // 歌词不阻塞播放。优先级：本地同名 .lrc → 插件 getLyrics（8s 超时）→ 暂无
      try {
        let lines: LyricLine[] = []
        let status: PlayerState['lyricsStatus'] = 'none'
        if (track.source === 'local') {
          const text = await readLyrics(track)
          if (get().currentId !== id) return
          lines = parseLrc(text)
          if (lines.length) status = 'local'
        }
        if (!lines.length && track.source === 'plugin' && track.pluginSong && track.pluginId) {
          const res = await fetchLyrics(track.pluginId, track.pluginSong)
          if (get().currentId !== id) return
          lines = res?.lrc ? parseLrc(res.lrc) : []
          if (!lines.length && res?.plain) lines = plainLyrics(res.plain)
          if (lines.length) status = 'online'
        }
        if (get().currentId === id) set({ lyrics: lines, lyricsStatus: status })
      } catch {
        if (get().currentId === id) set({ lyricsStatus: 'none' })
      }
    },

    toggle: () => {
      const s = get()
      if (!s.currentId) {
        if (s.tracks.length) void s.playTrack(s.tracks[0].id)
        else s.showNotice('先选择一个音乐文件夹，再开始播放', 'info')
        return
      }
      if (s.isPlaying) {
        engine.pause()
        return
      }
      // 媒体源缺失（上次加载失败、Blob URL 被回收）时重新解析
      if (!engine.el.src || engine.el.error) {
        void s.playTrack(s.currentId)
        return
      }
      engine.play().catch((e) => s.showNotice(`播放失败：${errorMessage(e)}`, 'error'))
    },

    next: (fromEnded = false) => {
      const { tracks, currentId, playMode, queue } = get()
      // 单曲循环只在「自然播完」时生效；手动点下一首仍要前进
      if (fromEnded && playMode === 'repeat-one' && currentId) {
        engine.seek(0)
        void engine.play()
        return
      }
      // 显式「接下来播放」队列优先于曲库顺序
      if (queue.length) {
        const item = queue[0]
        set({ queue: queue.slice(1) })
        startQueueItem(item)
        return
      }
      if (!tracks.length) return
      const i = tracks.findIndex((t) => t.id === currentId)
      let target: number
      if (playMode === 'shuffle' && tracks.length > 1) {
        do {
          target = Math.floor(Math.random() * tracks.length)
        } while (target === i)
      } else {
        target = i < 0 ? 0 : (i + 1) % tracks.length
      }
      void get().playTrack(tracks[target].id)
    },

    prev: () => {
      const { tracks, currentId, progress } = get()
      if (!tracks.length) return
      if (progress > 3) {
        engine.seek(0)
        set({ progress: 0 })
        return
      }
      const i = tracks.findIndex((t) => t.id === currentId)
      const target = i < 0 ? 0 : (i - 1 + tracks.length) % tracks.length
      void get().playTrack(tracks[target].id)
    },

    seek: (seconds) => {
      engine.seek(seconds)
      set({ progress: seconds })
    },
    setVolume: (v) => {
      const volume = Math.min(1, Math.max(0, v))
      engine.setVolume(volume)
      saveVolume(volume)
      set({ volume, muted: volume === 0 ? get().muted : false })
    },
    toggleMute: () => {
      const muted = !get().muted
      engine.setMuted(muted)
      set({ muted })
    },
    cyclePlayMode: () => {
      const order: PlayMode[] = ['sequence', 'repeat-one', 'shuffle']
      const nextMode = order[(order.indexOf(get().playMode) + 1) % order.length]
      savePlayMode(nextMode)
      set({ playMode: nextMode })
    },
    setProgress: (progress) => set({ progress }),
    setDuration: (duration) => set({ duration }),
    setPlaying: (isPlaying) => set({ isPlaying }),
    setBuffering: (buffering) => set({ buffering }),
    showNotice: (text, kind = 'info') =>
      set({ notice: { id: Date.now() + Math.random(), text, kind } }),
    dismissNotice: () => set({ notice: null }),

    /* -------------------- 插件管理 -------------------- */
    initPlugins: async () => {
      const list = await hydratePlugins()
      set({ plugins: list })
    },
    refreshPlugins: () => set({ plugins: listPlugins() }),

    importPluginUrl: async (url) => {
      try {
        const p = await installFromUrl(url)
        get().refreshPlugins()
        invalidate()
        get().showNotice(`已安装音源「${p.name}」v${p.version}`, 'success')
        return true
      } catch (e) {
        get().showNotice(`插件导入失败：${errorMessage(e)}`, 'error')
        return false
      }
    },
    importPluginFile: async (file) => {
      try {
        const p = await installFromFile(file)
        get().refreshPlugins()
        invalidate()
        get().showNotice(`已安装音源「${p.name}」v${p.version}`, 'success')
        return true
      } catch (e) {
        get().showNotice(`插件导入失败：${errorMessage(e)}`, 'error')
        return false
      }
    },
    importDemoPlugin: async () => {
      return get().importPluginUrl('/demo-plugins/cadence-demo.js')
    },
    togglePlugin: async (id) => {
      const p = get().plugins.find((x) => x.id === id)
      if (!p) return
      const enable = !p.enabled
      setPluginEnabled(id, enable)
      get().refreshPlugins()
      // 启用时先等模块恢复，再清空派生缓存，避免紧接着的搜索/榜单读到空模块表
      if (enable) await reloadPlugin(id)
      else get().showNotice(`已停用音源「${p.name}」`, 'info')
      invalidate()
    },
    removePlugin: (id) => {
      registryRemovePlugin(id)
      get().refreshPlugins()
      invalidate()
      get().showNotice('已移除该音源插件', 'info')
    },

    /* -------------------- 全网搜索 -------------------- */
    runOnlineSearch: async (query) => {
      const q = query.trim()
      const seq = ++searchSeq
      const enabled = get().plugins.filter((p) => p.enabled && p.status === 'ok')
      if (!q || !enabled.length) {
        set({ online: emptyOnline(q) })
        return
      }
      set({
        online: { query: q, songs: [], loading: true, errors: [], sources: enabled.map((p) => p.name) },
      })
      const r = await searchAll(q)
      if (seq !== searchSeq) return // 已被更新的搜索取代
      set({
        online: {
          query: q,
          songs: r.songs,
          loading: false,
          errors: r.errors,
          sources: r.sources,
        },
      })
      if (r.errors.length) {
        get().showNotice(`${r.errors.length} 个音源搜索失败：${r.errors[0].message}`, 'error')
      }
    },

    /* -------------------- 在线播放 -------------------- */
    playOnline: async (song) => {
      const id = `plugin:${song.key}`
      if (!get().tracks.some((t) => t.id === id)) {
        set({ tracks: [...get().tracks, makeOnlineTrack(song, '')] })
      }
      // 这里会先切换 currentId，内部再调用 playTrack；提前记一次历史，
      // playTrack 看到 prevId===id 就不会重复记。
      const prevId = get().currentId
      if (prevId && prevId !== id) pushHistory(prevId)
      set({
        currentId: id,
        progress: 0,
        duration: 0,
        buffering: true,
        lyrics: [],
        lyricsStatus: 'loading',
      })
      try {
        // 每次点击都重新解析直链，避免插件返回的临时链接过期
        const media = await resolveMedia(song.pluginId, toPluginSong(song))
        if (get().currentId !== id) return
        set({
          tracks: get().tracks.map((t) => (t.id === id ? { ...t, mediaUrl: media.url } : t)),
        })
        await get().playTrack(id)
      } catch (e) {
        if (get().currentId !== id) return
        set({ isPlaying: false, buffering: false, lyricsStatus: 'none' })
        get().showNotice(`无法播放《${song.title}》：${errorMessage(e)}`, 'error')
      }
    },

    /* -------------------- 榜单 -------------------- */
    loadChart: async (chartId, force = false) => {
      const cached = get().charts[chartId]
      if (!force && cached && (cached.songs.length || cached.errors.length)) return
      const enabled = get().plugins.filter((p) => p.enabled && p.status === 'ok')
      const seq = (chartSeq.get(chartId) ?? 0) + 1
      chartSeq.set(chartId, seq)
      const withChart = enabled.filter((p) => !!p.capabilities.getChart)
      if (!withChart.length) {
        set({
          charts: {
            ...get().charts,
            [chartId]: { chartId, songs: [], loading: false, errors: [], sources: [] },
          },
        })
        return
      }
      set({
        charts: {
          ...get().charts,
          [chartId]: {
            chartId,
            songs: [],
            loading: true,
            errors: [],
            sources: withChart.map((p) => p.name),
          },
        },
      })
      const r = await getChartAll(chartId)
      if (chartSeq.get(chartId) !== seq) return
      set({
        charts: {
          ...get().charts,
          [chartId]: {
            chartId,
            songs: r.songs,
            loading: false,
            errors: r.errors,
            sources: r.sources,
          },
        },
      })
      if (r.errors.length) {
        get().showNotice(`${r.errors.length} 个音源榜单读取失败：${r.errors[0].message}`, 'error')
      }
    },

    /* -------------------- 下载队列 -------------------- */
    addDownload: (song) => {
      const existing = get().downloads.find(
        (t) => t.song.id === song.id && t.pluginId === song.pluginId &&
          (t.status === 'queued' || t.status === 'resolving' || t.status === 'downloading' || t.status === 'done'),
      )
      if (existing) {
        get().showNotice(`《${song.title}》已在下载队列/曲库中`, 'info')
        return
      }
      const task: DownloadTask = {
        id: `dl:${song.key}:${Date.now()}:${Math.floor(Math.random() * 1000)}`,
        song: toPluginSong(song),
        pluginId: song.pluginId,
        pluginName: song.pluginName,
        fileName: downloadFileName(song.title, song.artist, 'mp3'),
        status: 'queued',
        progress: 0,
        received: 0,
        total: 0,
        addedAt: Date.now(),
      }
      set({ downloads: [task, ...get().downloads] })
      get().showNotice(`已加入下载队列：${song.title}`, 'info')
      void runDownload(task.id)
    },
    retryDownload: (id) => {
      const t = get().downloads.find((x) => x.id === id)
      if (!t || runningDownloads.has(id)) return
      patchTask(id, { status: 'queued', progress: 0, received: 0, total: 0, error: undefined })
      void runDownload(id)
    },
    cancelDownload: (id) => {
      downloadAborts.get(id)?.abort()
      patchTask(id, { status: 'canceled', error: undefined })
    },
    removeDownload: (id) => {
      downloadAborts.get(id)?.abort()
      const t = get().downloads.find((x) => x.id === id)
      if (t?.blobUrl) URL.revokeObjectURL(t.blobUrl)
      set({ downloads: get().downloads.filter((x) => x.id !== id) })
    },
    clearFinished: () => {
      for (const t of get().downloads) {
        if ((t.status === 'done' || t.status === 'canceled') && t.blobUrl) {
          URL.revokeObjectURL(t.blobUrl)
        }
      }
      set({ downloads: get().downloads.filter((t) => t.status !== 'done' && t.status !== 'canceled') })
    },
    setDownloadDir: (dir) => {
      saveDownloadDir(dir)
      set({ downloadDir: dir })
    },
    chooseDownloadDir: async () => {
      const dir = await pickDownloadDir()
      if (dir) {
        get().setDownloadDir(dir)
        get().showNotice(`下载目录已设为 ${dir}`, 'success')
      } else {
        get().showNotice(
          '浏览器模式下载到内存曲库；完成后可用「另存」按钮保存到磁盘',
          'info',
        )
      }
    },

    /* -------------------- Phase 4 · 播放队列 -------------------- */
    addToQueue: (source, mode = 'later') => {
      const item = itemFrom(source)
      // 同一首歌重复加入时移到新位置，不产生重复项
      const rest = get().queue.filter((q) => q.id !== item.id)
      set({ queue: mode === 'next' ? [item, ...rest] : [...rest, item] })
      get().showNotice(
        mode === 'next'
          ? `《${item.title}》将在下一首播放`
          : `《${item.title}》已加入队列 · 共 ${rest.length + 1} 首`,
        'info',
      )
    },
    playQueueItem: (id) => {
      const item = get().queue.find((q) => q.id === id)
      if (!item) return
      set({ queue: get().queue.filter((q) => q.id !== id) })
      startQueueItem(item)
    },
    removeQueueItem: (id) => set({ queue: get().queue.filter((q) => q.id !== id) }),
    moveQueueItem: (id, dir) => {
      const q = [...get().queue]
      const i = q.findIndex((x) => x.id === id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= q.length) return
      const tmp = q[i]
      q[i] = q[j]
      q[j] = tmp
      set({ queue: q })
    },
    moveQueueItemTo: (from, to) => {
      const q = [...get().queue]
      if (from < 0 || from >= q.length || to < 0 || to >= q.length || from === to) return
      const [item] = q.splice(from, 1)
      q.splice(to, 0, item)
      set({ queue: q })
    },
    clearQueue: () => set({ queue: [] }),
    toggleQueue: () => set({ queueOpen: !get().queueOpen, eqOpen: false }),
    closePanels: () => set({ queueOpen: false, eqOpen: false, importOpen: false }),
    toggleImport: () => set({ importOpen: !get().importOpen, queueOpen: false, eqOpen: false }),
    closeImport: () => set({ importOpen: false }),
    toggleEq: () => set({ eqOpen: !get().eqOpen, queueOpen: false }),

    /* -------------------- Phase 4 · 均衡器 -------------------- */
    setEqEnabled: (enabled) => commitEq({ ...get().eq, enabled }),
    setEqBand: (index, gain) => {
      if (index < 0 || index >= EQ_FLAT.length) return
      const gains = [...get().eq.gains]
      gains[index] = clampGain(gain)
      // 手动拖动即视为启用 EQ，并把预设标记为自定义
      commitEq({ enabled: true, gains, preset: 'custom' })
    },
    applyEqPreset: (presetId) => {
      const preset = EQ_PRESETS.find((p) => p.id === presetId)
      if (!preset) return
      commitEq({ enabled: true, gains: [...preset.gains], preset: preset.id })
    },
    resetEq: () => commitEq({ enabled: false, gains: [...EQ_FLAT], preset: 'flat' }),

    /* -------------------- Phase 5 · 自定义 EQ 预设 -------------------- */
    saveCustomEq: (name) => {
      const clean = name.trim().slice(0, 24) || '未命名预设'
      const preset: CustomEqPreset = {
        id: makeCustomEqId(),
        name: clean,
        gains: [...get().eq.gains],
        createdAt: Date.now(),
      }
      const list = [...get().customEqPresets, preset].slice(-50)
      saveCustomEqPresets(list)
      set({ customEqPresets: list })
      // 保存后直接切换到该预设，让面板状态与实际生效曲线一致
      commitEq({ ...get().eq, enabled: true, preset: preset.id })
      get().showNotice(`已保存均衡器预设「${clean}」`, 'success')
    },
    applyCustomEq: (id) => {
      const preset = get().customEqPresets.find((p) => p.id === id)
      if (!preset) return
      commitEq({ enabled: true, gains: [...preset.gains], preset: preset.id })
    },
    deleteCustomEq: (id) => {
      const preset = get().customEqPresets.find((p) => p.id === id)
      const list = get().customEqPresets.filter((p) => p.id !== id)
      saveCustomEqPresets(list)
      set({ customEqPresets: list })
      // 如果删掉的正是当前生效的预设，回落到「自定义」但保留当前曲线
      if (get().eq.preset === id) set({ eq: { ...get().eq, preset: 'custom' } })
      if (preset) get().showNotice(`已删除预设「${preset.name}」`, 'info')
    },

    /* -------------------- Phase 6 · 收藏与歌单 -------------------- */
    toggleFavorite: (source) => {
      const ref = refFrom(source)
      const exists = get().favorites.some((f) => f.id === ref.id)
      const list = exists
        ? get().favorites.filter((f) => f.id !== ref.id)
        : [ref, ...get().favorites]
      saveFavorites(list)
      set({ favorites: list })
      get().showNotice(
        exists ? `已取消收藏《${ref.title}》` : `已收藏《${ref.title}》`,
        'info',
      )
    },
    removeFavorite: (id) => {
      const list = get().favorites.filter((f) => f.id !== id)
      if (list.length === get().favorites.length) return
      saveFavorites(list)
      set({ favorites: list })
    },
    isFavorite: (id) => get().favorites.some((f) => f.id === id),

    playSongRef: (ref) => playRef(ref),

    playSongList: (refs) => {
      if (!refs.length) return
      // 第一首立即播放，其余进入显式队列（复用队列优先级与出队逻辑）
      const [first, ...rest] = refs
      const items = rest
        .map((ref) => {
          if (ref.kind === 'online' && ref.online) return songToItem(ref.online)
          const t = get().tracks.find((x) => x.id === ref.id)
          return t ? trackToItem(t) : null
        })
        .filter((x): x is QueueItem => !!x)
      set({ queue: items, queueOpen: false, eqOpen: false })
      playRef(first)
      get().showNotice(`开始播放 · ${refs.length} 首`, 'info')
    },

    createPlaylist: (name) => {
      const clean = name.trim().slice(0, 40) || '新建歌单'
      const now = Date.now()
      const playlist: Playlist = { id: makePlaylistId(), name: clean, songs: [], createdAt: now, updatedAt: now }
      const list = [...get().playlists, playlist]
      savePlaylists(list)
      set({ playlists: list, activePlaylistId: playlist.id })
      get().showNotice(`已创建歌单「${clean}」`, 'success')
      return playlist.id
    },
    renamePlaylist: (id, name) => {
      const clean = name.trim().slice(0, 40)
      if (!clean) return
      const list = get().playlists.map((p) => (p.id === id ? { ...p, name: clean, updatedAt: Date.now() } : p))
      savePlaylists(list)
      set({ playlists: list })
    },
    deletePlaylist: (id) => {
      const pl = get().playlists.find((p) => p.id === id)
      const list = get().playlists.filter((p) => p.id !== id)
      savePlaylists(list)
      set({ playlists: list, activePlaylistId: get().activePlaylistId === id ? null : get().activePlaylistId })
      if (pl) get().showNotice(`已删除歌单「${pl.name}」`, 'info')
    },
    openPlaylist: (id) => set({ activePlaylistId: id, view: id ? 'playlists' : get().view }),
    addToPlaylist: (playlistId, source) => {
      const ref = refFrom(source)
      const list = get().playlists.map((p) => {
        if (p.id !== playlistId) return p
        if (p.songs.some((s) => s.id === ref.id)) return p
        return { ...p, songs: [...p.songs, ref], updatedAt: Date.now() }
      })
      savePlaylists(list)
      set({ playlists: list })
      const pl = list.find((p) => p.id === playlistId)
      get().showNotice(`已加入歌单「${pl?.name ?? ''}」：${ref.title}`, 'success')
    },
    removeFromPlaylist: (playlistId, songId) => {
      const list = get().playlists.map((p) =>
        p.id === playlistId ? { ...p, songs: p.songs.filter((s) => s.id !== songId), updatedAt: Date.now() } : p,
      )
      savePlaylists(list)
      set({ playlists: list })
    },

    /* -------------------- Phase 7 · 导入导出 -------------------- */
    exportBackup: () => {
      const s = get()
      return buildBackup(s.favorites, s.playlists, s.customEqPresets)
    },
    importBackup: (payload, mode) => {
      const s = get()
      const incoming = payload.data

      const mergeById = <T extends { id: string }>(current: T[], next: T[]): T[] => {
        const ids = new Set(next.map((x) => x.id))
        // 冲突项以导入为准（next 在前），未冲突的本地项保留在后
        return [...next, ...current.filter((x) => !ids.has(x.id))]
      }

      const favorites = mode === 'replace' ? incoming.favorites : mergeById(s.favorites, incoming.favorites)
      const playlists = mode === 'replace' ? incoming.playlists : mergeById(s.playlists, incoming.playlists)
      const customEqPresets =
        mode === 'replace' ? incoming.customEqPresets : mergeById(s.customEqPresets, incoming.customEqPresets)

      saveFavorites(favorites)
      savePlaylists(playlists)
      saveCustomEqPresets(customEqPresets)

      // 替换模式下，若当前生效的自定义预设已不在新列表里，标记回落到「自定义」但保留曲线
      let eq = s.eq
      if (eq.preset.startsWith('custom:') && !customEqPresets.some((p) => p.id === eq.preset)) {
        eq = { ...eq, preset: 'custom' }
        saveEq(eq)
        engine.setEq(eq.enabled, eq.gains)
      }

      set({
        favorites,
        playlists,
        customEqPresets,
        eq,
        activePlaylistId: playlists.some((p) => p.id === s.activePlaylistId) ? s.activePlaylistId : null,
      })

      const verb = mode === 'replace' ? '已覆盖导入' : '已合并导入'
      get().showNotice(
        `${verb} · ${favorites.length} 收藏 / ${playlists.length} 歌单`,
        'success',
      )
      return {
        favorites: favorites.length,
        playlists: playlists.length,
        customEqPresets: customEqPresets.length,
      }
    },
  }
})

/** 组件里复用的选择器：取当前曲目 */
export function selectCurrentTrack(s: PlayerState): Track | null {
  return s.tracks.find((t) => t.id === s.currentId) ?? null
}

if (import.meta.env.DEV) {
  ;(window as unknown as { __cadenceStore?: typeof usePlayerStore }).__cadenceStore =
    usePlayerStore
  ;(window as unknown as { __cadenceActivePlugins?: typeof activePlugins }).__cadenceActivePlugins =
    activePlugins
}
