import type { CSSProperties } from 'react'
import { useEffect, useRef } from 'react'
import { Activity, Disc3, Loader2, Mic2, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import EmptyState from '../components/EmptyState'
import FavoriteButton from '../components/FavoriteButton'
import Spectrum from '../components/Spectrum'
import VinylDisc from '../components/VinylDisc'
import { PLAY_MODE_LABEL } from '../lib/constants'
import { coverColors, formatTime } from '../lib/metadata'
import { selectCurrentTrack, usePlayerStore } from '../store/usePlayerStore'

export default function NowPlayingView() {
  const current = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const buffering = usePlayerStore((s) => s.buffering)
  const progress = usePlayerStore((s) => s.progress)
  const duration = usePlayerStore((s) => s.duration)
  const lyrics = usePlayerStore((s) => s.lyrics)
  const lyricsStatus = usePlayerStore((s) => s.lyricsStatus)
  const theme = usePlayerStore((s) => s.theme)
  const playMode = usePlayerStore((s) => s.playMode)
  const toggle = usePlayerStore((s) => s.toggle)
  const next = usePlayerStore((s) => s.next)
  const prev = usePlayerStore((s) => s.prev)
  const seek = usePlayerStore((s) => s.seek)
  const setView = usePlayerStore((s) => s.setView)
  const lyricsBox = useRef<HTMLDivElement>(null)

  let activeLine = -1
  for (let i = 0; i < lyrics.length; i += 1) {
    if (lyrics[i].time <= progress + 0.25) activeLine = i
    else break
  }

  useEffect(() => {
    const box = lyricsBox.current
    if (!box || activeLine < 0) return
    const node = box.querySelector<HTMLElement>('[data-active="true"]')
    if (node) {
      box.scrollTo({
        top: node.offsetTop - box.clientHeight / 2 + node.clientHeight / 2,
        behavior: 'smooth',
      })
    }
  }, [activeLine, current?.id])

  if (!current) {
    return (
      <div className="page">
        <EmptyState
          icon={<Disc3 size={32} />}
          title="还没有正在播放的歌曲"
          description="从本地曲库双击一首歌，或先选择一个音乐文件夹开始。"
          action={
            <button className="btn btn--primary" onClick={() => setView('library')}>
              前往本地曲库
            </button>
          }
        />
      </div>
    )
  }

  const colors = coverColors(current.coverSeed)
  // 只有跨域在线直链才会让 AnalyserNode 静音；同源（含相对路径）可正常分析
  const crossOrigin = (() => {
    if (current.source !== 'plugin' || !current.mediaUrl) return false
    try {
      return new URL(current.mediaUrl, window.location.href).origin !== window.location.origin
    } catch {
      return true
    }
  })()
  const maxDuration = Math.max(duration, 1)
  const pct = duration > 0 ? (progress / duration) * 100 : 0
  const style = {
    '--np-glow': colors.glow,
    '--range-fill': `${Math.min(100, Math.max(0, pct))}%`,
  } as unknown as CSSProperties

  return (
    <div className="np" style={style}>
      <div className="np-ambient" />

      <div className="np-grid">
        <div className="np-left">
          <VinylDisc track={current} playing={isPlaying} />
          <div className="np-controls">
            <button className="icon-btn" onClick={prev} title="上一首" aria-label="上一首">
              <SkipBack size={20} fill="currentColor" />
            </button>
            <button className="np-play" onClick={toggle} title={isPlaying ? '暂停' : '播放'}>
              {buffering ? <Loader2 size={23} className="spin" /> : isPlaying ? <Pause size={23} fill="currentColor" /> : <Play size={23} fill="currentColor" />}
            </button>
            <button className="icon-btn" onClick={() => next(false)} title="下一首" aria-label="下一首">
              <SkipForward size={20} fill="currentColor" />
            </button>
          </div>
          <div className="np-mode">{PLAY_MODE_LABEL[playMode]}</div>
        </div>

        <div className="np-right">
          <div className="np-head">
            <span className="eyebrow"><Activity size={13} /> NOW PLAYING · 实时频谱</span>
            <div className="np-title-row">
              <h1>{current.title}</h1>
              <FavoriteButton song={current} size={20} />
            </div>
            <p>{current.artist} <span>·</span> {current.album}</p>
          </div>

          <div className="np-progress">
            <span>{formatTime(progress)}</span>
            <input
              className="range range--progress"
              type="range"
              min={0}
              max={maxDuration}
              step={0.1}
              value={Math.min(progress, maxDuration)}
              onChange={(e) => seek(Number(e.target.value))}
              aria-label="播放进度"
            />
            <span>{duration ? formatTime(duration) : '0:00'}</span>
          </div>

          <div className="np-lyrics-head">
            <Mic2 size={15} /> 歌词
            <span className="np-lyrics-source">
              {lyricsStatus === 'local'
                ? '本地 .lrc'
                : lyricsStatus === 'online'
                  ? '在线歌词 · 插件'
                  : lyricsStatus === 'loading'
                    ? '读取中…'
                    : '暂无'}
            </span>
          </div>
          <div className="np-lyrics" ref={lyricsBox}>
            {lyrics.length ? (
              lyrics.map((line, i) => (
                <p
                  key={`${line.time}-${i}`}
                  data-active={i === activeLine}
                  className={i === activeLine ? 'is-active' : ''}
                >
                  {line.text}
                </p>
              ))
            ) : (
              <div className="np-lyrics-empty">
                <Mic2 size={22} />
                <strong>{lyricsStatus === 'loading' ? '正在查找同名 .lrc…' : '这首歌还没有歌词'}</strong>
                <span>
                  把与音频同名的 <code>.lrc</code> 放在同一文件夹即可自动读取；
                  没有本地歌词时，会尝试调用音源插件的在线歌词（8 秒超时，不会卡住播放）。
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="np-spectrum">
        <div className="np-spectrum__label">
          <Activity size={14} /> SPECTRUM{' '}
          <span>
            {crossOrigin
              ? '在线音源 · 跨域直链可能无频谱数据（已自动降级）'
              : current.source === 'plugin'
                ? '在线音源 · 同源直链 · Web Audio 实时频谱'
                : 'Web Audio API · AnalyserNode'}
          </span>
        </div>
        <Spectrum active={isPlaying} bars={56} height={104} theme={theme} />
      </div>
    </div>
  )
}
