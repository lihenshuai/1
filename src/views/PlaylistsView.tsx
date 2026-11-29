import { useState } from 'react'
import {
  ArrowLeft,
  Disc3,
  Download,
  FolderUp,
  ListMusic,
  Music2,
  Pencil,
  Play,
  Plus,
  Trash2,
} from 'lucide-react'
import EmptyState from '../components/EmptyState'
import SongRefList from '../components/SongRefList'
import { backupFileName, buildBackup, downloadBackup } from '../lib/backup'
import { usePlayerStore } from '../store/usePlayerStore'

/** 歌单详情：曲目列表 + 播放全部 + 移除 + 重命名 */
function PlaylistDetail({ playlistId }: { playlistId: string }) {
  const playlist = usePlayerStore((s) => s.playlists.find((p) => p.id === playlistId))
  const currentId = usePlayerStore((s) => s.currentId)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const openPlaylist = usePlayerStore((s) => s.openPlaylist)
  const playSongList = usePlayerStore((s) => s.playSongList)
  const removeFromPlaylist = usePlayerStore((s) => s.removeFromPlaylist)
  const deletePlaylist = usePlayerStore((s) => s.deletePlaylist)
  const renamePlaylist = usePlayerStore((s) => s.renamePlaylist)
  const setView = usePlayerStore((s) => s.setView)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState('')

  const exportThis = () => {
    if (!playlist) return
    // 单歌单导出：只把当前歌单放进备份，收藏与 EQ 预设留空
    downloadBackup(
      buildBackup([], [playlist], []),
      backupFileName().replace('playlists', `playlist-${playlist.name.slice(0, 12).replace(/[\\/:*?"<>|]/g, '_')}`),
    )
  }

  if (!playlist) {
    return (
      <div className="page">
        <EmptyState icon={<ListMusic size={30} />} title="歌单不存在" description="它可能已被删除。"
          action={<button className="btn btn--primary" onClick={() => openPlaylist(null)}>返回歌单列表</button>} />
      </div>
    )
  }

  const doRename = () => {
    renamePlaylist(playlist.id, name)
    setRenaming(false)
    setName('')
  }

  return (
    <div className="page">
      <div className="pl-detail__bar">
        <button className="btn btn--ghost btn--sm" onClick={() => openPlaylist(null)}>
          <ArrowLeft size={15} /> 所有歌单
        </button>
      </div>
      <div className="page-head">
        <div className="pl-detail__title">
          <div className="pl-detail__cover"><ListMusic size={30} /></div>
          <div>
            <span className="eyebrow"><ListMusic size={13} /> PLAYLIST</span>
            {renaming ? (
              <div className="pl-detail__rename">
                <input
                  autoFocus
                  className="pl-detail__input"
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') doRename()
                    if (e.key === 'Escape') setRenaming(false)
                  }}
                />
                <button className="btn btn--primary btn--sm" onClick={doRename}>保存</button>
              </div>
            ) : (
              <h1>{playlist.name}</h1>
            )}
            <p>{playlist.songs.length} 首歌曲 · 创建于 {new Date(playlist.createdAt).toLocaleDateString('zh-CN')}</p>
          </div>
        </div>
        <div className="page-head__actions">
          <button
            className="btn btn--ghost btn--sm"
            onClick={exportThis}
            title="导出此歌单为 JSON"
          >
            <Download size={14} /> 导出
          </button>
          <button
            className="btn btn--ghost btn--sm"
            onClick={() => { setName(playlist.name); setRenaming(true) }}
            title="重命名"
          >
            <Pencil size={14} /> 重命名
          </button>
          <button
            className="btn btn--ghost btn--sm pl-danger"
            onClick={() => {
              if (window.confirm(`确定删除歌单「${playlist.name}」吗？`)) deletePlaylist(playlist.id)
            }}
            title="删除歌单"
          >
            <Trash2 size={14} /> 删除
          </button>
          {playlist.songs.length > 0 && (
            <button className="btn btn--primary" onClick={() => playSongList(playlist.songs)}>
              <Play size={16} fill="currentColor" /> 播放全部
            </button>
          )}
        </div>
      </div>

      {playlist.songs.length ? (
        <div className="panel">
          <SongRefList
            refs={playlist.songs}
            currentId={currentId}
            isPlaying={isPlaying}
            onRemove={(songId) => removeFromPlaylist(playlist.id, songId)}
          />
          <p className="panel__footnote">
            在曲库或全网结果里点「加入歌单」可继续添加歌曲到这里
            <button className="text-btn" onClick={() => setView('library')}>前往曲库</button>
          </p>
        </div>
      ) : (
        <div className="panel panel--empty">
          <EmptyState
            icon={<Music2 size={30} />}
            title="这个歌单还是空的"
            description="到曲库或全网搜索结果里，点歌曲右侧的「加入歌单」按钮，就能把它放进这里。"
            action={<button className="btn btn--primary" onClick={() => setView('library')}><Disc3 size={16} /> 去添加歌曲</button>}
          />
        </div>
      )}
    </div>
  )
}

/** 歌单总览：卡片网格 + 新建歌单 */
export default function PlaylistsView() {
  const playlists = usePlayerStore((s) => s.playlists)
  const activePlaylistId = usePlayerStore((s) => s.activePlaylistId)
  const createPlaylist = usePlayerStore((s) => s.createPlaylist)
  const openPlaylist = usePlayerStore((s) => s.openPlaylist)
  const playSongList = usePlayerStore((s) => s.playSongList)
  const toggleImport = usePlayerStore((s) => s.toggleImport)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')

  if (activePlaylistId) return <PlaylistDetail playlistId={activePlaylistId} />

  const doCreate = () => {
    createPlaylist(name || `歌单 ${playlists.length + 1}`)
    setName('')
    setCreating(false)
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <span className="eyebrow"><ListMusic size={13} /> PLAYLISTS</span>
          <h1>我的歌单</h1>
          <p>{playlists.length ? `共 ${playlists.length} 个歌单 · 保存在本机` : '按心情、场景整理你的音乐'}</p>
        </div>
        <div className="page-head__actions">
          <button className="btn btn--ghost btn--sm" onClick={toggleImport} title="导入或导出歌单">
            <FolderUp size={14} /> 导入 / 导出
          </button>
          {creating ? (
            <div className="pl-new-inline">
              <input
                autoFocus
                className="pl-detail__input"
                maxLength={40}
                placeholder="歌单名称"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') doCreate()
                  if (e.key === 'Escape') setCreating(false)
                }}
              />
              <button className="btn btn--primary btn--sm" onClick={doCreate}>创建</button>
            </div>
          ) : (
            <button className="btn btn--primary" onClick={() => setCreating(true)}>
              <Plus size={16} /> 新建歌单
            </button>
          )}
        </div>
      </div>

      {playlists.length ? (
        <div className="pl-grid">
          {playlists.map((p) => (
            <div className="pl-card" key={p.id}>
              <button className="pl-card__cover" onClick={() => openPlaylist(p.id)} title={`打开 ${p.name}`}>
                <ListMusic size={34} />
                {p.songs.length > 0 && (
                  <span className="pl-card__play" onClick={(e) => { e.stopPropagation(); playSongList(p.songs) }}>
                    <Play size={16} fill="currentColor" />
                  </span>
                )}
              </button>
              <button className="pl-card__name" onClick={() => openPlaylist(p.id)}>{p.name}</button>
              <span className="pl-card__count">{p.songs.length} 首</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="panel panel--empty">
          <EmptyState
            icon={<ListMusic size={30} />}
            title="还没有歌单"
            description="创建一个歌单，把喜欢的歌按主题整理起来。歌单保存在本机，刷新后依然在。"
            action={<button className="btn btn--primary" onClick={() => setCreating(true)}><Plus size={16} /> 新建歌单</button>}
          />
        </div>
      )}
    </div>
  )
}
