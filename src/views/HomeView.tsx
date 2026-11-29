import {
  ArrowRight,
  ChevronRight,
  Clock3,
  Flame,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Music2,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import AlbumArt from '../components/AlbumArt'
import EmptyState from '../components/EmptyState'
import TrackList from '../components/TrackList'
import VinylDisc from '../components/VinylDisc'
import { CHARTS } from '../lib/constants'
import { formatSize } from '../lib/metadata'
import { selectCurrentTrack, usePlayerStore } from '../store/usePlayerStore'

const CHART_ICONS = {
  flame: Flame,
  sparkles: Sparkles,
  trending: TrendingUp,
}

function greeting(): string {
  const h = new Date().getHours()
  if (h < 5) return '夜深了'
  if (h < 11) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
}

export default function HomeView() {
  const tracks = usePlayerStore((s) => s.tracks)
  const folderLabel = usePlayerStore((s) => s.folderLabel)
  const current = usePlayerStore(selectCurrentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const setView = usePlayerStore((s) => s.setView)
  const selectChart = usePlayerStore((s) => s.selectChart)
  const scanFolder = usePlayerStore((s) => s.scanFolder)
  const scanning = usePlayerStore((s) => s.scanning)

  const totalSize = tracks.reduce((sum, t) => sum + t.size, 0)

  return (
    <div className="home">
      <section className="hero">
        <div className="hero__glow" />
        <div className="hero__content">
          <span className="eyebrow">
            <Sparkles size={13} /> LOCAL FIRST · 只属于你的播放列表
          </span>
          <h1>
            {greeting()}，<br />
            今天听点什么？
          </h1>
          <p>
            选择本机文件夹，Cadence 会把它变成一座曲库。
            装上音源插件后，搜索、榜单与下载才会接上你自己的音源。
          </p>
          <div className="hero__actions">
            <button className="btn btn--primary" onClick={() => void scanFolder()} disabled={scanning}>
              <FolderPlus size={18} />
              {scanning ? '正在扫描…' : '选择音乐文件夹'}
            </button>
            <button className="btn btn--ghost" onClick={() => setView('library')}>
              浏览曲库 <ArrowRight size={16} />
            </button>
          </div>
        </div>
        <div className="hero__disc">
          <VinylDisc track={current} playing={isPlaying} className="vinyl-wrap--small" />
        </div>
      </section>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-card__icon"><Music2 size={19} /></span>
          <span className="stat-card__label">曲库曲目</span>
          <strong className="stat-card__value">
            {tracks.length} <small>首</small>
          </strong>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon"><HardDrive size={19} /></span>
          <span className="stat-card__label">音频总容量</span>
          <strong className="stat-card__value">{formatSize(totalSize)}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon"><FolderOpen size={19} /></span>
          <span className="stat-card__label">当前曲库</span>
          <strong className="stat-card__value stat-card__value--text">
            {folderLabel || '尚未选择'}
          </strong>
        </div>
      </div>

      <section className="section">
        <div className="section-head">
          <div>
            <h2>榜单</h2>
            <span className="section-sub">数据来自已加载音源插件的 getChart()</span>
          </div>
          <button className="text-btn" onClick={() => setView('charts')}>
            查看全部 <ChevronRight size={16} />
          </button>
        </div>
        <div className="chart-grid">
          {CHARTS.map((chart) => {
            const Icon = CHART_ICONS[chart.icon]
            return (
              <button
                key={chart.id}
                className="chart-card"
                style={{ background: chart.gradient }}
                onClick={() => selectChart(chart.id)}
                type="button"
              >
                <span className="chart-card__icon"><Icon size={22} /></span>
                <span className="chart-card__text">
                  <strong>{chart.name}</strong>
                  <small>{chart.subtitle}</small>
                </span>
                <span className="chart-card__top">TOP 20</span>
                <ChevronRight className="chart-card__arrow" size={18} />
              </button>
            )
          })}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <h2>最近添加</h2>
            <span className="section-sub">来自 {folderLabel || '本地文件夹'}</span>
          </div>
          {tracks.length > 6 && (
            <button className="text-btn" onClick={() => setView('library')}>
              全部 {tracks.length} 首 <ChevronRight size={16} />
            </button>
          )}
        </div>
        {tracks.length ? (
          <TrackList tracks={tracks.slice(0, 6)} compact />
        ) : (
          <div className="empty-panel">
            <EmptyState
              compact
              icon={<AlbumArt track={null} size={52} />}
              title="曲库还是空的"
              description="选择一个装有音频文件的文件夹，扫描完成后双击任意歌曲即可播放。"
              action={
                <button className="btn btn--primary btn--sm" onClick={() => void scanFolder()}>
                  <FolderPlus size={16} /> 选择文件夹
                </button>
              }
            />
            <div className="hint-row">
              <Clock3 size={14} /> 支持 MP3 / FLAC / WAV / M4A / AAC / OGG 等常见格式
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
