import {
  BarChart3,
  Disc3,
  Download,
  FolderOpen,
  Heart,
  Home,
  Library,
  ListMusic,
  Puzzle,
  Waves,
} from 'lucide-react'
import { MODE_LABEL } from '../platform'
import { usePlayerStore } from '../store/usePlayerStore'
import type { ViewId } from '../types'

interface NavItem {
  id: ViewId
  label: string
  icon: typeof Home
}

const GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: '音乐',
    items: [
      { id: 'home', label: '首页', icon: Home },
      { id: 'library', label: '本地曲库', icon: Library },
      { id: 'now-playing', label: '正在播放', icon: Disc3 },
    ],
  },
  {
    label: '我的收藏',
    items: [
      { id: 'favorites', label: '我喜欢的', icon: Heart },
      { id: 'playlists', label: '我的歌单', icon: ListMusic },
    ],
  },
  {
    label: '发现与管理',
    items: [
      { id: 'charts', label: '榜单', icon: BarChart3 },
      { id: 'downloads', label: '下载管理', icon: Download },
      { id: 'plugins', label: '音源管理', icon: Puzzle },
    ],
  },
]

export default function Sidebar() {
  const view = usePlayerStore((s) => s.view)
  const setView = usePlayerStore((s) => s.setView)
  const trackCount = usePlayerStore((s) => s.tracks.length)
  const folderLabel = usePlayerStore((s) => s.folderLabel)
  const activeDownloads = usePlayerStore(
    (s) => s.downloads.filter((t) => ['queued', 'resolving', 'downloading'].includes(t.status)).length,
  )
  const pluginCount = usePlayerStore(
    (s) => s.plugins.filter((p) => p.enabled && p.status === 'ok').length,
  )
  const favoriteCount = usePlayerStore((s) => s.favorites.length)
  const playlistCount = usePlayerStore((s) => s.playlists.length)

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand__mark">
          <Waves size={23} strokeWidth={2.4} />
        </div>
        <div className="brand__text">
          <strong>Cadence</strong>
          <span>LOCAL FIRST</span>
        </div>
      </div>

      <nav className="nav" aria-label="主导航">
        {GROUPS.map((group) => (
          <div className="nav-group" key={group.label}>
            <span className="nav-group__label">{group.label}</span>
            {group.items.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  className={`nav-item ${view === item.id ? 'is-active' : ''}`}
                  onClick={() => setView(item.id)}
                  type="button"
                >
                  <Icon size={18} strokeWidth={view === item.id ? 2.2 : 1.9} />
                  <span>{item.label}</span>
                  {item.id === 'downloads' && activeDownloads > 0 && (
                    <em className="nav-badge nav-badge--live">{activeDownloads}</em>
                  )}
                  {item.id === 'plugins' && pluginCount > 0 && (
                    <em className="nav-badge nav-badge--count">{pluginCount}</em>
                  )}
                  {item.id === 'favorites' && favoriteCount > 0 && (
                    <em className="nav-badge nav-badge--count">{favoriteCount}</em>
                  )}
                  {item.id === 'playlists' && playlistCount > 0 && (
                    <em className="nav-badge nav-badge--count">{playlistCount}</em>
                  )}
                </button>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="sidebar__footer">
        <div className="library-chip">
          <span className="library-chip__icon">
            <FolderOpen size={17} />
          </span>
          <span className="library-chip__text">
            <small>当前曲库</small>
            <strong>{folderLabel || '尚未选择'}</strong>
          </span>
          <span className="library-chip__count">{trackCount}</span>
        </div>
        <div className="sidebar__meta">{MODE_LABEL} · Phase 8</div>
      </div>
    </aside>
  )
}
