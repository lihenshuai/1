import { FolderPlus, Globe, Loader2, Monitor, Moon, Search, Sun, X } from 'lucide-react'
import { IS_TAURI, MODE_LABEL } from '../platform'
import { usePlayerStore } from '../store/usePlayerStore'

export default function TopBar() {
  const query = usePlayerStore((s) => s.searchQuery)
  const setSearchQuery = usePlayerStore((s) => s.setSearchQuery)
  const theme = usePlayerStore((s) => s.theme)
  const toggleTheme = usePlayerStore((s) => s.toggleTheme)
  const scanFolder = usePlayerStore((s) => s.scanFolder)
  const scanning = usePlayerStore((s) => s.scanning)

  return (
    <header className="topbar">
      <div className="search-box">
        <Search size={17} className="search-box__icon" />
        <input
          id="global-search"
          type="search"
          value={query}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="搜索本地曲库与全网音源…"
          autoComplete="off"
          spellCheck={false}
          aria-label="全局搜索"
        />
        {query ? (
          <button className="icon-btn icon-btn--tiny" onClick={() => setSearchQuery('')} aria-label="清空搜索">
            <X size={15} />
          </button>
        ) : (
          <kbd className="search-box__kbd">⌘ K</kbd>
        )}
      </div>

      <div className="topbar__actions">
        <span className="mode-chip" title={IS_TAURI ? '由 Tauri 读取本机文件' : '由浏览器 File API 读取所选文件夹'}>
          {IS_TAURI ? <Monitor size={14} /> : <Globe size={14} />}
          {MODE_LABEL}
        </span>
        <button
          className="icon-btn icon-btn--bordered"
          onClick={toggleTheme}
          title={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
          aria-label="切换主题"
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button className="btn btn--primary btn--sm" onClick={() => void scanFolder()} disabled={scanning}>
          {scanning ? <Loader2 size={16} className="spin" /> : <FolderPlus size={16} />}
          {scanning ? '扫描中…' : '选择文件夹'}
        </button>
      </div>
    </header>
  )
}
