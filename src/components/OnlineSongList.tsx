import { Check, Download, Globe2, ListPlus, Loader2, Play, RotateCw } from 'lucide-react'
import { formatTime } from '../lib/metadata'
import { usePlayerStore } from '../store/usePlayerStore'
import type { OnlineSong } from '../types'
import AddToPlaylistButton from './AddToPlaylistButton'
import AlbumArt from './AlbumArt'
import FavoriteButton from './FavoriteButton'

interface Props {
  songs: OnlineSong[]
  /** 榜单场景显示名次（01、02…），搜索场景显示序号 */
  ranked?: boolean
  loading?: boolean
  showSource?: boolean
  emptyText?: string
}

export default function OnlineSongList({
  songs,
  ranked = false,
  loading = false,
  showSource = true,
  emptyText = '没有找到匹配的歌曲',
}: Props) {
  const playOnline = usePlayerStore((s) => s.playOnline)
  const addDownload = usePlayerStore((s) => s.addDownload)
  const addToQueue = usePlayerStore((s) => s.addToQueue)
  const downloads = usePlayerStore((s) => s.downloads)
  const currentId = usePlayerStore((s) => s.currentId)

  if (loading) {
    return (
      <div className="song-skeleton">
        {Array.from({ length: 6 }, (_, i) => (
          <div className="song-skeleton__row" key={i}>
            <span className="song-skeleton__rank" />
            <span className="song-skeleton__art" />
            <span className="song-skeleton__lines"><i style={{ width: `${42 + ((i * 11) % 34)}%` }} /><i style={{ width: `${24 + ((i * 7) % 22)}%` }} /></span>
            <span className="song-skeleton__tag" />
          </div>
        ))}
      </div>
    )
  }

  if (!songs.length) {
    return <div className="song-empty">{emptyText}</div>
  }

  return (
    <div className="song-list">
      <div className="song-row song-row--head">
        <span>#</span>
        <span>歌曲</span>
        <span>时长</span>
        {showSource && <span>来源</span>}
        <span />
      </div>
      {songs.map((s, i) => {
        const active = currentId === `plugin:${s.key}`
        const dl = [...downloads].reverse().find(
          (t) => t.song.id === s.id && t.pluginId === s.pluginId,
        )
        const busy = dl && ['queued', 'resolving', 'downloading'].includes(dl.status)
        const done = dl?.status === 'done'
        const failed = dl?.status === 'error' || dl?.status === 'canceled'
        return (
          <div className={`song-row ${active ? 'is-current' : ''}`} key={s.key}>
            <span className="song-row__rank">
              {ranked ? String(i + 1).padStart(2, '0') : i + 1}
            </span>
            <div className="song-row__title">
              <AlbumArt seed={`${s.title}|${s.artist}`} title={s.title} cover={s.cover} size={40} />
              <div className="song-row__meta">
                <strong>{s.title}</strong>
                <small>{s.artist}{s.album ? ` · ${s.album}` : ''}</small>
              </div>
            </div>
            <span className="song-row__dur">{s.duration ? formatTime(s.duration) : '—'}</span>
            {showSource && (
              <span className="song-row__source" title={s.pluginName}>
                <Globe2 size={12} /> {s.pluginName}
              </span>
            )}
            <div className="song-row__actions">
              <button
                className="icon-btn icon-btn--tiny"
                onClick={() => void playOnline(s)}
                title={`播放 ${s.title}`}
                aria-label={`播放 ${s.title}`}
              >
                <Play size={15} fill="currentColor" />
              </button>
              <button
                className="icon-btn icon-btn--tiny"
                onClick={() => {
                  if (!busy && !done) addDownload(s)
                }}
                disabled={!!busy || !!done}
                title={done ? '已下载并入库' : busy ? '下载中' : failed ? '重新下载' : '加入下载队列'}
                aria-label="加入下载队列"
              >
                {busy ? (
                  <Loader2 size={15} className="spin" />
                ) : done ? (
                  <Check size={15} />
                ) : failed ? (
                  <RotateCw size={15} />
                ) : (
                  <Download size={15} />
                )}
              </button>
              <button
                className="icon-btn icon-btn--tiny"
                onClick={() => addToQueue(s, 'later')}
                title="加入播放队列"
                aria-label={`加入队列 ${s.title}`}
              >
                <ListPlus size={15} />
              </button>
              <FavoriteButton song={s} />
              <AddToPlaylistButton song={s} />
            </div>
          </div>
        )
      })}
    </div>
  )
}
