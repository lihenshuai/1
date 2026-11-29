import { Globe2, Play, X } from 'lucide-react'
import { usePlayerStore } from '../store/usePlayerStore'
import type { SongRef } from '../types'
import AlbumArt from './AlbumArt'

interface Props {
  refs: SongRef[]
  currentId: string | null
  isPlaying: boolean
  onRemove: (id: string) => void
  /** 显示来源标签（收藏页里区分在线曲目） */
  showSource?: boolean
}

export default function SongRefList({ refs, currentId, isPlaying, onRemove, showSource = true }: Props) {
  const playSongRef = usePlayerStore((s) => s.playSongRef)

  return (
    <div className="ref-list">
      {refs.map((ref, i) => {
        const active = currentId === ref.id
        return (
          <div className={`ref-row ${active ? 'is-current' : ''}`} key={ref.id}>
            <span className="ref-row__index">
              {active && isPlaying ? (
                <span className="playing-bars" aria-label="正在播放"><i /><i /><i /></span>
              ) : (
                <span className="track-row__num">{i + 1}</span>
              )}
            </span>
            <AlbumArt seed={ref.coverSeed} title={ref.title} cover={ref.cover} size={42} />
            <div className="ref-row__meta">
              <strong>{ref.title}</strong>
              <small>{ref.artist}{ref.album ? ` · ${ref.album}` : ''}</small>
            </div>
            {showSource && ref.kind === 'online' && (
              <span className="queue-row__tag"><Globe2 size={11} /> 在线</span>
            )}
            <div className="ref-row__actions">
              <button
                className="icon-btn icon-btn--tiny"
                onClick={() => playSongRef(ref)}
                title={`播放 ${ref.title}`}
                aria-label={`播放 ${ref.title}`}
              >
                <Play size={15} fill="currentColor" />
              </button>
              <button
                className="icon-btn icon-btn--tiny"
                onClick={() => onRemove(ref.id)}
                title="移除"
                aria-label={`移除 ${ref.title}`}
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
