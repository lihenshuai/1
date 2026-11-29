import { FolderUp, Heart, ListMusic, Play } from 'lucide-react'
import EmptyState from '../components/EmptyState'
import SongRefList from '../components/SongRefList'
import { usePlayerStore } from '../store/usePlayerStore'

export default function FavoritesView() {
  const favorites = usePlayerStore((s) => s.favorites)
  const currentId = usePlayerStore((s) => s.currentId)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const playSongList = usePlayerStore((s) => s.playSongList)
  const removeFavorite = usePlayerStore((s) => s.removeFavorite)
  const setView = usePlayerStore((s) => s.setView)
  const toggleImport = usePlayerStore((s) => s.toggleImport)

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <span className="eyebrow"><Heart size={13} /> FAVORITES</span>
          <h1>我喜欢的</h1>
          <p>{favorites.length ? `已收藏 ${favorites.length} 首 · 收藏会保存到本机` : '把你喜欢的歌汇到一起'}</p>
        </div>
        <div className="page-head__actions">
          <button className="btn btn--ghost btn--sm" onClick={toggleImport} title="导入或导出歌单">
            <FolderUp size={14} /> 导入 / 导出
          </button>
          {favorites.length > 0 && (
            <button className="btn btn--primary" onClick={() => playSongList(favorites)}>
              <Play size={16} fill="currentColor" /> 播放全部
            </button>
          )}
        </div>
      </div>

      {favorites.length ? (
        <div className="panel">
          <SongRefList
            refs={favorites}
            currentId={currentId}
            isPlaying={isPlaying}
            onRemove={removeFavorite}
          />
        </div>
      ) : (
        <div className="panel panel--empty">
          <EmptyState
            icon={<Heart size={30} />}
            title="还没有收藏的歌曲"
            description="在曲库或全网搜索结果里点爱心按钮，歌曲就会出现在这里。收藏只保存在本机，不会上传。"
            action={
              <button className="btn btn--primary" onClick={() => setView('library')}>
                <ListMusic size={16} /> 去曲库逛逛
              </button>
            }
          />
        </div>
      )}
    </div>
  )
}
