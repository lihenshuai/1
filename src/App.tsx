import { useEffect, useRef } from 'react'
import { engine } from './audio/engine'
import {
  clearMediaSession,
  initMediaSession,
  setEmbeddedCoverLookup,
  syncMediaMetadata,
  syncPlaybackState,
  syncPositionState,
} from './lib/mediaSession'
import { applyTheme } from './lib/persist'
import { selectCurrentTrack, usePlayerStore } from './store/usePlayerStore'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import PlayerBar from './components/PlayerBar'
import QueueDrawer from './components/QueueDrawer'
import EQPanel from './components/EQPanel'
import ImportDialog from './components/ImportDialog'
import Toast from './components/Toast'
import HomeView from './views/HomeView'
import LibraryView from './views/LibraryView'
import FavoritesView from './views/FavoritesView'
import PlaylistsView from './views/PlaylistsView'
import NowPlayingView from './views/NowPlayingView'
import SearchView from './views/SearchView'
import ChartsView from './views/ChartsView'
import DownloadsView from './views/DownloadsView'
import PluginsView from './views/PluginsView'

export default function App() {
  const view = usePlayerStore((s) => s.view)
  const theme = usePlayerStore((s) => s.theme)
  const importOpen = usePlayerStore((s) => s.importOpen)
  const contentRef = useRef<HTMLElement>(null)

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  // 启动时恢复已安装的音源插件（重新求值 ESM 模块）
  useEffect(() => {
    void usePlayerStore.getState().initPlugins()
  }, [])

  // 把持久化的 EQ 设置同步给音频引擎（音频图尚未建立时只记录状态）
  useEffect(() => {
    const eq = usePlayerStore.getState().eq
    engine.setEq(eq.enabled, eq.gains)
  }, [])

  // 把音频引擎事件桥接到全局状态（引擎本身不依赖 store，保持单向依赖）
  useEffect(() => {
    const s = () => usePlayerStore.getState()
    const offs = [
      engine.on('time', (p) => s().setProgress(Number(p) || 0)),
      engine.on('duration', (p) => {
        const d = Number(p)
        if (Number.isFinite(d) && d > 0) s().setDuration(d)
      }),
      engine.on('play', () => usePlayerStore.setState({ isPlaying: true, buffering: false })),
      engine.on('pause', () => usePlayerStore.setState({ isPlaying: false })),
      engine.on('loading', () => s().setBuffering(true)),
      engine.on('ready', () => s().setBuffering(false)),
      engine.on('ended', () => s().next(true)),
      engine.on('error', (p) => {
        s().setBuffering(false)
        s().showNotice(String(p ?? '媒体加载失败'), 'error')
      }),
    ]
    return () => offs.forEach((off) => off())
  }, [])

  // 媒体会话：把播放状态暴露给系统媒体控制中心与全局媒体键（Phase 8）
  useEffect(() => {
    const s = () => usePlayerStore.getState()
    // 内嵌封面回查：媒体会话模块拿到曲目信息后，从这里找到带文件句柄的 Track 解析真封面
    setEmbeddedCoverLookup((info) => {
      const cur = selectCurrentTrack(s())
      if (cur && cur.id === info.id) return cur
      return s().tracks.find((t) => t.id === info.id) ?? null
    })

    const supported = initMediaSession({
      onPlay: () => { if (!s().isPlaying) s().toggle() },
      onPause: () => { if (s().isPlaying) s().toggle() },
      onStop: () => { if (s().isPlaying) s().toggle() },
      onPrev: () => s().prev(),
      onNext: () => s().next(),
      onSeekTo: (seconds) => s().seek(seconds),
      onSeekBy: (delta) => s().seek(s().progress + delta),
    })

    if (!supported) return

    // 当前曲目 / 播放状态变化时同步元数据与状态
    let lastId: string | null = null
    let lastPlaying: boolean | null = null
    const push = () => {
      const st = s()
      if (st.currentId !== lastId) {
        lastId = st.currentId
        const cur = selectCurrentTrack(st)
        syncMediaMetadata(
          cur
            ? {
                id: cur.id,
                title: cur.title,
                artist: cur.artist,
                album: cur.album,
                cover: cur.cover,
                coverSeed: cur.coverSeed,
              }
            : null,
        )
      }
      if (st.isPlaying !== lastPlaying) {
        lastPlaying = st.isPlaying
        syncPlaybackState(st.isPlaying)
      }
    }
    push()
    const unsubStore = usePlayerStore.subscribe(push)

    // 进度同步挂在引擎 time / duration 事件上（秒级节流在模块内部完成）
    const offs = [
      engine.on('time', (p) => syncPositionState(Number(p) || 0, engine.el.duration || 0)),
      engine.on('duration', (p) => syncPositionState(engine.el.currentTime || 0, Number(p) || 0)),
    ]

    return () => {
      unsubStore()
      offs.forEach((off) => off())
      clearMediaSession()
    }
  }, [])

  // 全局快捷键
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      const typing =
        el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        document.getElementById('global-search')?.focus()
        return
      }
      if (typing) {
        if (e.key === 'Escape') (el as HTMLInputElement).blur()
        return
      }
      const s = usePlayerStore.getState()
      switch (e.code) {
        case 'Space':
          e.preventDefault()
          s.toggle()
          break
        case 'ArrowRight':
          e.preventDefault()
          s.seek(s.progress + 5)
          break
        case 'ArrowLeft':
          e.preventDefault()
          s.seek(s.progress - 5)
          break
        case 'ArrowUp':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault()
            s.setVolume(s.volume + 0.05)
          }
          break
        case 'ArrowDown':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault()
            s.setVolume(s.volume - 0.05)
          }
          break
        case 'KeyM':
          s.toggleMute()
          break
        case 'KeyQ':
          s.toggleQueue()
          break
        case 'KeyE':
          s.toggleEq()
          break
        case 'KeyF': {
          const cur = s.tracks.find((t) => t.id === s.currentId)
          if (cur) s.toggleFavorite(cur)
          break
        }
        case 'Escape':
          if (s.importOpen) s.closeImport()
          else if (s.queueOpen || s.eqOpen) s.closePanels()
          else if (s.searchQuery) s.setSearchQuery('')
          break
        default:
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 })
    // 切换页面（含搜索跳转）时收起浮层，避免抽屉悬在新页面上
    usePlayerStore.getState().closePanels()
  }, [view])

  const renderView = () => {
    switch (view) {
      case 'library':
        return <LibraryView />
      case 'favorites':
        return <FavoritesView />
      case 'playlists':
        return <PlaylistsView />
      case 'now-playing':
        return <NowPlayingView />
      case 'search':
        return <SearchView />
      case 'charts':
        return <ChartsView />
      case 'downloads':
        return <DownloadsView />
      case 'plugins':
        return <PluginsView />
      default:
        return <HomeView />
    }
  }

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-column">
        <TopBar />
        <main className="content" ref={contentRef}>
          <div className="content-inner view-enter" key={view}>
            {renderView()}
          </div>
        </main>
      </div>
      <PlayerBar />
      <QueueDrawer />
      <EQPanel />
      <ImportDialog open={importOpen} onClose={() => usePlayerStore.getState().closeImport()} />
      <Toast />
    </div>
  )
}
