import { FolderPlus, ListMusic, Music2, Trash2 } from 'lucide-react'
import EmptyState from '../components/EmptyState'
import TrackList from '../components/TrackList'
import { usePlayerStore } from '../store/usePlayerStore'

export default function LibraryView() {
  const tracks = usePlayerStore((s) => s.tracks)
  const folderLabel = usePlayerStore((s) => s.folderLabel)
  const folderPath = usePlayerStore((s) => s.folderPath)
  const scanning = usePlayerStore((s) => s.scanning)
  const scanFolder = usePlayerStore((s) => s.scanFolder)
  const clearLibrary = usePlayerStore((s) => s.clearLibrary)

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <span className="eyebrow"><ListMusic size={13} /> LOCAL LIBRARY</span>
          <h1>本地曲库</h1>
          <p>
            {tracks.length
              ? `共 ${tracks.length} 首${folderPath ? ` · ${folderPath}` : ''}`
              : '扫描一个文件夹，把散落的音频整理成播放列表'}
          </p>
        </div>
        <div className="page-head__actions">
          {tracks.length > 0 && (
            <button className="btn btn--ghost btn--sm" onClick={clearLibrary} title="清空当前播放列表">
              <Trash2 size={15} /> 清空
            </button>
          )}
          <button className="btn btn--primary" onClick={() => void scanFolder()} disabled={scanning}>
            <FolderPlus size={17} /> {scanning ? '扫描中…' : folderLabel ? '重新选择文件夹' : '选择文件夹'}
          </button>
        </div>
      </div>

      {tracks.length ? (
        <div className="panel">
          <TrackList tracks={tracks} />
        </div>
      ) : (
        <div className="panel panel--empty">
          <EmptyState
            icon={<Music2 size={30} />}
            title="还没有导入任何歌曲"
            description="点击右上角按钮选择一个文件夹。Cadence 会递归扫描其中的音频文件，并按文件名推断艺术家与标题。"
            action={
              <button className="btn btn--primary" onClick={() => void scanFolder()}>
                <FolderPlus size={17} /> 选择音乐文件夹
              </button>
            }
          />
          <p className="panel__footnote">双击列表中的任意一行即可播放 · 空格键暂停/继续</p>
        </div>
      )}
    </div>
  )
}
