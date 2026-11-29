import { useState } from 'react'
import { ListPlus, ListStart, Play } from 'lucide-react'
import { formatSize } from '../lib/metadata'
import { usePlayerStore } from '../store/usePlayerStore'
import type { Track } from '../types'
import AddToPlaylistButton from './AddToPlaylistButton'
import AlbumArt from './AlbumArt'
import FavoriteButton from './FavoriteButton'

interface Props {
  tracks: Track[]
  compact?: boolean
  showHeader?: boolean
}

export default function TrackList({ tracks, compact = false, showHeader = true }: Props) {
  const currentId = usePlayerStore((s) => s.currentId)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const playTrack = usePlayerStore((s) => s.playTrack)
  const addToQueue = usePlayerStore((s) => s.addToQueue)
  const [selected, setSelected] = useState<string | null>(null)

  if (!tracks.length) return null

  return (
    <div className={`track-list ${compact ? 'track-list--compact' : ''}`}>
      {showHeader && (
        <div className="track-row track-row--head">
          <span>#</span>
          <span>标题</span>
          <span>格式</span>
          <span>大小</span>
          <span />
        </div>
      )}
      {tracks.map((track, i) => {
        const active = track.id === currentId
        return (
          <div
            key={track.id}
            className={`track-row ${active ? 'is-current' : ''} ${selected === track.id ? 'is-selected' : ''}`}
            onClick={() => setSelected(track.id)}
            onDoubleClick={() => void playTrack(track.id)}
            title="双击播放"
          >
            <span className="track-row__index">
              {active && isPlaying ? (
                <span className="playing-bars" aria-label="正在播放">
                  <i /><i /><i />
                </span>
              ) : (
                <span className="track-row__num">{i + 1}</span>
              )}
              <Play className="track-row__hover-play" size={14} fill="currentColor" />
            </span>
            <span className="track-row__title">
              <AlbumArt track={track} size={compact ? 38 : 44} />
              <span className="track-row__meta">
                <strong>{track.title}</strong>
                <small>{track.artist}</small>
              </span>
            </span>
            <span className="track-row__format">{track.ext.toUpperCase() || 'AUDIO'}</span>
            <span className="track-row__size">{formatSize(track.size)}</span>
            <span className="track-row__action">
              <button
                className="icon-btn icon-btn--tiny"
                onClick={(e) => {
                  e.stopPropagation()
                  void playTrack(track.id)
                }}
                aria-label={`播放 ${track.title}`}
                title="播放"
              >
                <Play size={16} fill="currentColor" />
              </button>
              <button
                className="icon-btn icon-btn--tiny"
                onClick={(e) => {
                  e.stopPropagation()
                  addToQueue(track, 'next')
                }}
                aria-label={`下一首播放 ${track.title}`}
                title="下一首播放"
              >
                <ListStart size={15} />
              </button>
              <button
                className="icon-btn icon-btn--tiny"
                onClick={(e) => {
                  e.stopPropagation()
                  addToQueue(track, 'later')
                }}
                aria-label={`加入队列 ${track.title}`}
                title="加入播放队列"
              >
                <ListPlus size={15} />
              </button>
              <FavoriteButton song={track} />
              <AddToPlaylistButton song={track} />
            </span>
          </div>
        )
      })}
    </div>
  )
}
