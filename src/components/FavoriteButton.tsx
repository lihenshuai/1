import { Heart } from 'lucide-react'
import { usePlayerStore } from '../store/usePlayerStore'
import type { OnlineSong, Track } from '../types'

interface Props {
  song: Track | OnlineSong
  size?: number
  className?: string
}

/** 收藏/取消收藏按钮：本地曲目与在线歌曲共用，id 由 store 统一计算 */
export default function FavoriteButton({ song, size = 15, className = '' }: Props) {
  const favorites = usePlayerStore((s) => s.favorites)
  const toggleFavorite = usePlayerStore((s) => s.toggleFavorite)
  const id = 'key' in song ? `plugin:${song.key}` : song.id
  const active = favorites.some((f) => f.id === id)

  return (
    <button
      className={`icon-btn icon-btn--tiny fav-btn ${active ? 'is-fav' : ''} ${className}`}
      onClick={(e) => {
        e.stopPropagation()
        toggleFavorite(song)
      }}
      title={active ? '取消收藏' : '收藏'}
      aria-label={active ? '取消收藏' : '收藏'}
    >
      <Heart size={size} fill={active ? 'currentColor' : 'none'} />
    </button>
  )
}
