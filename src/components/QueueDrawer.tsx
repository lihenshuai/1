import { useState } from 'react'
import type { DragEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Globe2,
  GripVertical,
  History,
  ListMusic,
  Music2,
  Play,
  Trash2,
  X,
} from 'lucide-react'
import { selectCurrentTrack, usePlayerStore } from '../store/usePlayerStore'
import type { QueueItem } from '../types'
import AlbumArt from './AlbumArt'

interface RowProps {
  item: QueueItem
  index: number
  total: number
  history?: boolean
  /** 拖拽相关（仅「接下来播放」列表传入） */
  drag?: {
    isDragging: boolean
    isOver: boolean
    onDragStart: () => void
    onDragEnter: () => void
    onDragOver: (e: DragEvent) => void
    onDrop: () => void
    onDragEnd: () => void
  }
}

function QueueRow({ item, index, total, history = false, drag }: RowProps) {
  const playQueueItem = usePlayerStore((s) => s.playQueueItem)
  const removeQueueItem = usePlayerStore((s) => s.removeQueueItem)
  const moveQueueItem = usePlayerStore((s) => s.moveQueueItem)
  const playTrack = usePlayerStore((s) => s.playTrack)

  return (
    <div
      className={[
        'queue-row',
        drag?.isDragging ? 'is-dragging' : '',
        drag?.isOver ? 'is-dragover' : '',
      ].filter(Boolean).join(' ')}
      draggable={!!drag && !history}
      onDragStart={drag ? (e) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', item.id)
        drag.onDragStart()
      } : undefined}
      onDragEnter={drag?.onDragEnter}
      onDragOver={drag?.onDragOver}
      onDrop={drag ? (e) => {
        e.preventDefault()
        drag.onDrop()
      } : undefined}
      onDragEnd={drag?.onDragEnd}
    >
      <span className="queue-row__index">
        {drag ? (
          <GripVertical size={14} className="queue-row__grip" aria-hidden="true" />
        ) : history ? (
          <History size={13} />
        ) : (
          index + 1
        )}
      </span>
      <AlbumArt seed={item.coverSeed} title={item.title} cover={item.cover} size={38} />
      <div className="queue-row__meta">
        <strong>{item.title}</strong>
        <small>{item.artist}</small>
      </div>
      {!history && item.kind === 'online' && (
        <span className="queue-row__tag"><Globe2 size={11} /> 在线</span>
      )}
      <div className="queue-row__actions">
        {history ? (
          <button
            className="icon-btn icon-btn--tiny"
            title={`重播 ${item.title}`}
            aria-label={`重播 ${item.title}`}
            onClick={() => item.trackId && void playTrack(item.trackId)}
          >
            <Play size={14} fill="currentColor" />
          </button>
        ) : (
          <>
            <button
              className="icon-btn icon-btn--tiny"
              title="上移"
              aria-label={`上移 ${item.title}`}
              disabled={index === 0}
              onClick={() => moveQueueItem(item.id, -1)}
            >
              <ArrowUp size={13} />
            </button>
            <button
              className="icon-btn icon-btn--tiny"
              title="下移"
              aria-label={`下移 ${item.title}`}
              disabled={index === total - 1}
              onClick={() => moveQueueItem(item.id, 1)}
            >
              <ArrowDown size={13} />
            </button>
            <button
              className="icon-btn icon-btn--tiny"
              title="立即播放并移出队列"
              aria-label={`播放队列项 ${item.title}`}
              onClick={() => playQueueItem(item.id)}
            >
              <Play size={14} fill="currentColor" />
            </button>
            <button
              className="icon-btn icon-btn--tiny"
              title="从队列移除"
              aria-label={`移除 ${item.title}`}
              onClick={() => removeQueueItem(item.id)}
            >
              <X size={14} />
            </button>
          </>
        )}
      </div>
    </div>
  )
}

export default function QueueDrawer() {
  const open = usePlayerStore((s) => s.queueOpen)
  const queue = usePlayerStore((s) => s.queue)
  const history = usePlayerStore((s) => s.history)
  const current = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const closePanels = usePlayerStore((s) => s.closePanels)
  const clearQueue = usePlayerStore((s) => s.clearQueue)
  const moveQueueItemTo = usePlayerStore((s) => s.moveQueueItemTo)
  const [tab, setTab] = useState<'next' | 'history'>('next')
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)

  if (!open) return null

  const endDrag = () => {
    setDragIndex(null)
    setOverIndex(null)
  }

  const dropAt = (to: number) => {
    if (dragIndex !== null && dragIndex !== to) moveQueueItemTo(dragIndex, to)
    endDrag()
  }

  return (
    <div className="drawer-layer">
      <div className="drawer-backdrop" onClick={closePanels} />
      <aside className="drawer" role="dialog" aria-label="播放队列">
        <header className="drawer__head">
          <div>
            <span className="eyebrow"><ListMusic size={13} /> QUEUE</span>
            <h2>播放队列</h2>
          </div>
          <button className="icon-btn" onClick={closePanels} title="关闭" aria-label="关闭播放队列">
            <X size={19} />
          </button>
        </header>

        <div className="drawer__current">
          <AlbumArt track={current} size={50} />
          <div className="drawer__current-meta">
            <small>正在播放</small>
            <strong>{current?.title ?? '还没有开始播放'}</strong>
            <span>{current?.artist ?? '从曲库或全网结果里选一首歌'}</span>
          </div>
          {isPlaying && (
            <span className="playing-bars" aria-label="正在播放"><i /><i /><i /></span>
          )}
        </div>

        <div className="drawer__tabs">
          <button
            className={tab === 'next' ? 'is-active' : ''}
            onClick={() => setTab('next')}
          >
            接下来播放 <em>{queue.length}</em>
          </button>
          <button
            className={tab === 'history' ? 'is-active' : ''}
            onClick={() => setTab('history')}
          >
            最近播放 <em>{history.length}</em>
          </button>
        </div>

        <div className="drawer__body">
          {tab === 'next' ? (
            queue.length ? (
              <>
                <div className="queue-list" onDragLeave={(e) => {
                  // 离开整个列表时清除高亮（但仍在列表内子元素间移动时忽略）
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverIndex(null)
                }}>
                  {queue.map((item, i) => (
                    <QueueRow
                      key={item.id}
                      item={item}
                      index={i}
                      total={queue.length}
                      drag={{
                        isDragging: dragIndex === i,
                        isOver: overIndex === i && dragIndex !== i,
                        onDragStart: () => setDragIndex(i),
                        onDragEnter: () => setOverIndex(i),
                        onDragOver: (e) => {
                          e.preventDefault()
                          e.dataTransfer.dropEffect = 'move'
                          if (overIndex !== i) setOverIndex(i)
                        },
                        onDrop: () => dropAt(i),
                        onDragEnd: endDrag,
                      }}
                    />
                  ))}
                </div>
                <div className="drawer__foot">
                  <button className="text-btn" onClick={clearQueue}>
                    <Trash2 size={13} /> 清空队列
                  </button>
                  <span>拖动排序 · 队列优先于曲库顺序</span>
                </div>
              </>
            ) : (
              <div className="drawer__empty">
                <ListMusic size={26} />
                <strong>队列是空的</strong>
                <span>在曲库或全网结果里点「加入队列」，歌曲会排在这里</span>
              </div>
            )
          ) : history.length ? (
            <div className="queue-list">
              {[...history].reverse().map((item, i) => (
                <QueueRow key={item.id} item={item} index={i} total={history.length} history />
              ))}
            </div>
          ) : (
            <div className="drawer__empty">
              <Music2 size={26} />
              <strong>还没有播放记录</strong>
              <span>切换歌曲后，最近听过的 60 首会显示在这里</span>
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
