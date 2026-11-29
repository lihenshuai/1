import type { CSSProperties } from 'react'
import {
  ListMusic,
  Loader2,
  Maximize2,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { formatTime } from '../lib/metadata'
import { PLAY_MODE_LABEL } from '../lib/constants'
import { selectCurrentTrack, usePlayerStore } from '../store/usePlayerStore'
import AlbumArt from './AlbumArt'
import FavoriteButton from './FavoriteButton'

function rangeStyle(pct: number): CSSProperties {
  return { '--range-fill': `${Math.min(100, Math.max(0, pct))}%` } as unknown as CSSProperties
}

export default function PlayerBar() {
  const current = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const buffering = usePlayerStore((s) => s.buffering)
  const progress = usePlayerStore((s) => s.progress)
  const duration = usePlayerStore((s) => s.duration)
  const volume = usePlayerStore((s) => s.volume)
  const muted = usePlayerStore((s) => s.muted)
  const playMode = usePlayerStore((s) => s.playMode)
  const setView = usePlayerStore((s) => s.setView)
  const toggle = usePlayerStore((s) => s.toggle)
  const next = usePlayerStore((s) => s.next)
  const prev = usePlayerStore((s) => s.prev)
  const seek = usePlayerStore((s) => s.seek)
  const setVolume = usePlayerStore((s) => s.setVolume)
  const toggleMute = usePlayerStore((s) => s.toggleMute)
  const cyclePlayMode = usePlayerStore((s) => s.cyclePlayMode)
  const queueCount = usePlayerStore((s) => s.queue.length)
  const queueOpen = usePlayerStore((s) => s.queueOpen)
  const eqOpen = usePlayerStore((s) => s.eqOpen)
  const eqEnabled = usePlayerStore((s) => s.eq.enabled)
  const toggleQueue = usePlayerStore((s) => s.toggleQueue)
  const toggleEq = usePlayerStore((s) => s.toggleEq)

  const ModeIcon = playMode === 'shuffle' ? Shuffle : playMode === 'repeat-one' ? Repeat1 : Repeat
  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2
  const maxDuration = Math.max(duration, 1)
  const progressPct = duration > 0 ? (progress / duration) * 100 : 0

  return (
    <footer className="player-bar">
      <div className="pb-left">
        <AlbumArt track={current} size={58} />
        <div className="pb-meta">
          <strong>{current?.title ?? '还没有播放的歌曲'}</strong>
          <span>{current?.artist ?? '选择一个音乐文件夹开始聆听'}</span>
        </div>
        {current && <FavoriteButton song={current} className="pb-fav" />}
        <button
          className="icon-btn icon-btn--tiny pb-expand"
          onClick={() => setView('now-playing')}
          title="打开正在播放"
          aria-label="打开正在播放"
        >
          <Maximize2 size={15} />
        </button>
      </div>

      <div className="pb-center">
        <div className="pb-controls">
          <button
            className="icon-btn"
            onClick={cyclePlayMode}
            title={`播放模式：${PLAY_MODE_LABEL[playMode]}（点击切换）`}
            aria-label="切换播放模式"
          >
            <ModeIcon size={17} />
          </button>
          <button className="icon-btn" onClick={prev} title="上一首" aria-label="上一首">
            <SkipBack size={19} fill="currentColor" />
          </button>
          <button className="pb-play" onClick={toggle} title={isPlaying ? '暂停' : '播放'} aria-label={isPlaying ? '暂停' : '播放'}>
            {buffering ? (
              <Loader2 size={20} className="spin" />
            ) : isPlaying ? (
              <Pause size={20} fill="currentColor" />
            ) : (
              <Play size={20} fill="currentColor" />
            )}
          </button>
          <button className="icon-btn" onClick={() => next(false)} title="下一首" aria-label="下一首">
            <SkipForward size={19} fill="currentColor" />
          </button>
          <button
            className="icon-btn pb-lyrics"
            onClick={() => setView('now-playing')}
            title="歌词与频谱"
            aria-label="歌词与频谱"
          >
            <Mic2 size={17} />
          </button>
        </div>
        <div className="pb-progress">
          <span className="pb-time">{formatTime(progress)}</span>
          <input
            className="range range--progress"
            type="range"
            min={0}
            max={maxDuration}
            step={0.1}
            value={Math.min(progress, maxDuration)}
            onChange={(e) => seek(Number(e.target.value))}
            style={rangeStyle(progressPct)}
            aria-label="播放进度"
          />
          <span className="pb-time">{duration ? formatTime(duration) : '0:00'}</span>
        </div>
      </div>

      <div className="pb-right">
        <button
          className={`icon-btn pb-tool ${queueOpen ? 'is-on' : ''}`}
          onClick={toggleQueue}
          title="播放队列"
          aria-label="打开播放队列"
        >
          <ListMusic size={18} />
          {queueCount > 0 && <em className="pb-badge">{queueCount}</em>}
        </button>
        <button
          className={`icon-btn pb-tool ${eqOpen || eqEnabled ? 'is-on' : ''}`}
          onClick={toggleEq}
          title="均衡器"
          aria-label="打开均衡器"
        >
          <SlidersHorizontal size={18} />
        </button>
        <span className="pb-divider" />
        <button className="icon-btn" onClick={toggleMute} title={muted ? '取消静音' : '静音'} aria-label="静音">
          <VolumeIcon size={18} />
        </button>
        <input
          className="range range--volume"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={muted ? 0 : volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          style={rangeStyle((muted ? 0 : volume) * 100)}
          aria-label="音量"
        />
      </div>
    </footer>
  )
}
