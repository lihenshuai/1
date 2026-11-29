import { useEffect, useRef, useState } from 'react'
import { Check, FolderPlus, ListPlus, Plus } from 'lucide-react'
import { usePlayerStore } from '../store/usePlayerStore'
import type { OnlineSong, Track } from '../types'

interface Props {
  song: Track | OnlineSong
  className?: string
}

/** 「加入歌单」下拉：列出全部自建歌单，可就地新建歌单并加入 */
export default function AddToPlaylistButton({ song, className = '' }: Props) {
  const playlists = usePlayerStore((s) => s.playlists)
  const addToPlaylist = usePlayerStore((s) => s.addToPlaylist)
  const createPlaylist = usePlayerStore((s) => s.createPlaylist)
  const [open, setOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const boxRef = useRef<HTMLDivElement>(null)

  const songId = 'key' in song ? `plugin:${song.key}` : song.id
  const title = song.title

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  const doCreate = () => {
    const id = createPlaylist(name || `歌单 ${playlists.length + 1}`)
    addToPlaylist(id, song)
    setName('')
    setCreating(false)
    setOpen(false)
  }

  return (
    <div className={`pl-add ${className}`} ref={boxRef}>
      <button
        className="icon-btn icon-btn--tiny"
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
          setCreating(false)
        }}
        title="加入歌单"
        aria-label={`把 ${title} 加入歌单`}
      >
        <ListPlus size={15} />
      </button>
      {open && (
        <div className="pl-add__menu" onClick={(e) => e.stopPropagation()}>
          <div className="pl-add__head">加入歌单</div>
          <div className="pl-add__list">
            {playlists.length ? (
              playlists.map((p) => {
                const has = p.songs.some((s) => s.id === songId)
                return (
                  <button
                    key={p.id}
                    className="pl-add__item"
                    onClick={() => {
                      addToPlaylist(p.id, song)
                      setOpen(false)
                    }}
                  >
                    <FolderPlus size={13} />
                    <span>{p.name}</span>
                    {has && <Check size={13} className="pl-add__check" />}
                  </button>
                )
              })
            ) : (
              <div className="pl-add__empty">还没有歌单，新建一个吧</div>
            )}
          </div>
          {creating ? (
            <div className="pl-add__create">
              <input
                autoFocus
                className="pl-add__input"
                maxLength={40}
                placeholder="歌单名称"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') doCreate()
                  if (e.key === 'Escape') setCreating(false)
                }}
              />
              <button className="pl-add__create-btn" onClick={doCreate}>创建</button>
            </div>
          ) : (
            <button className="pl-add__new" onClick={() => setCreating(true)}>
              <Plus size={13} /> 新建歌单
            </button>
          )}
        </div>
      )}
    </div>
  )
}
