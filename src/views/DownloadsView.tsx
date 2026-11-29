import {
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  FolderOpen,
  HardDriveDownload,
  Info,
  Library,
  Loader2,
  Play,
  Plus,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react'
import AlbumArt from '../components/AlbumArt'
import { formatSize } from '../lib/metadata'
import { IS_TAURI } from '../platform'
import { usePlayerStore } from '../store/usePlayerStore'
import type { DownloadStatus, DownloadTask } from '../types'

const STEPS = [
  { icon: Plus, title: '加入队列', desc: '从搜索结果或榜单点击「下载」' },
  { icon: Loader2, title: '下载中', desc: '真实字节进度，可取消' },
  { icon: CheckCircle2, title: '完成入库', desc: '写入指定目录并自动并入曲库' },
]

const STATUS: Record<DownloadStatus, { label: string; cls: string }> = {
  queued: { label: '排队中', cls: 'queued' },
  resolving: { label: '解析地址', cls: 'resolving' },
  downloading: { label: '下载中', cls: 'downloading' },
  done: { label: '已完成 · 已入库', cls: 'done' },
  error: { label: '失败', cls: 'error' },
  canceled: { label: '已取消', cls: 'canceled' },
}

function TaskRow({ task }: { task: DownloadTask }) {
  const cancelDownload = usePlayerStore((s) => s.cancelDownload)
  const retryDownload = usePlayerStore((s) => s.retryDownload)
  const removeDownload = usePlayerStore((s) => s.removeDownload)
  const addDownload = usePlayerStore((s) => s.addDownload)
  const playTrack = usePlayerStore((s) => s.playTrack)
  const st = STATUS[task.status]
  const active = ['queued', 'resolving', 'downloading'].includes(task.status)

  return (
    <div className={`dl-row dl-row--${st.cls}`}>
      <AlbumArt seed={`${task.song.title}|${task.song.artist}`} title={task.song.title} size={48} />
      <div className="dl-row__body">
        <div className="dl-row__top">
          <strong>{task.song.title}</strong>
          <span className="dl-row__artist">{task.song.artist}</span>
          <span className={`dl-status dl-status--${st.cls}`}>
            {task.status === 'downloading' ? <Loader2 size={11} className="spin" /> : null}
            {st.label}
          </span>
        </div>
        <div className="dl-row__sub">
          来自 {task.pluginName} · {task.fileName}
          {task.savedPath && <span className="dl-row__path" title={task.savedPath}> → {task.savedPath}</span>}
        </div>
        <div className="dl-progress">
          <div className="dl-progress__track">
            <i style={{ width: `${Math.round(task.progress * 100)}%` }} />
          </div>
          <span className="dl-progress__pct">{Math.round(task.progress * 100)}%</span>
        </div>
        {task.error && <div className="dl-row__err">{task.error}</div>}
      </div>
      <div className="dl-row__ops">
        {task.status === 'done' && task.trackId && (
          <button className="icon-btn icon-btn--tiny" title="播放这首" onClick={() => void playTrack(task.trackId!)}>
            <Play size={15} fill="currentColor" />
          </button>
        )}
        {task.status === 'done' && task.blobUrl && (
          <a
            className="icon-btn icon-btn--tiny"
            href={task.blobUrl}
            download={task.fileName}
            title="另存到磁盘（浏览器模式）"
          >
            <HardDriveDownload size={15} />
          </a>
        )}
        {(task.status === 'error' || task.status === 'canceled') && (
          <button
            className="icon-btn icon-btn--tiny"
            title="重试"
            onClick={() =>
              task.status === 'canceled'
                ? addDownload({
                    ...task.song,
                    pluginId: task.pluginId,
                    pluginName: task.pluginName,
                    key: `${task.pluginId}:${task.song.id}`,
                  })
                : retryDownload(task.id)
            }
          >
            <RotateCw size={15} />
          </button>
        )}
        {active && (
          <button className="icon-btn icon-btn--tiny" title="取消" onClick={() => cancelDownload(task.id)}>
            <X size={15} />
          </button>
        )}
        <button className="icon-btn icon-btn--tiny" title="移除任务" onClick={() => removeDownload(task.id)}>
          <Trash2 size={15} />
        </button>
      </div>
      {task.status === 'done' && <Check className="dl-row__check" size={16} />}
    </div>
  )
}

export default function DownloadsView() {
  const setView = usePlayerStore((s) => s.setView)
  const tracks = usePlayerStore((s) => s.tracks)
  const downloads = usePlayerStore((s) => s.downloads)
  const downloadDir = usePlayerStore((s) => s.downloadDir)
  const chooseDownloadDir = usePlayerStore((s) => s.chooseDownloadDir)
  const clearFinished = usePlayerStore((s) => s.clearFinished)

  const activeCount = downloads.filter((t) => ['queued', 'resolving', 'downloading'].includes(t.status)).length
  const doneCount = downloads.filter((t) => t.status === 'done').length
  const finishedCount = doneCount + downloads.filter((t) => t.status === 'canceled').length

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <span className="eyebrow"><Download size={13} /> DOWNLOADS</span>
          <h1>下载管理</h1>
          <p>
            任务队列 · {activeCount} 个进行中 · {doneCount} 个已完成 · 完成后自动并入曲库
          </p>
        </div>
        <div className="page-head__actions">
          {finishedCount > 0 && (
            <button className="btn btn--ghost btn--sm" onClick={clearFinished}>
              <Trash2 size={15} /> 清除已完成
            </button>
          )}
          <button className="btn btn--ghost btn--sm" onClick={() => setView('library')}>
            <Library size={15} /> 查看曲库（{tracks.length}）
          </button>
        </div>
      </div>

      <div className="dl-settings">
        <span className="dl-settings__icon"><FolderOpen size={18} /></span>
        <div className="dl-settings__text">
          <strong>下载目录</strong>
          <span>
            {IS_TAURI
              ? downloadDir || '尚未指定（点右侧按钮选择）'
              : '浏览器模式：下载内容登记进内存曲库，完成后可用「另存」按钮保存到磁盘'}
          </span>
        </div>
        {IS_TAURI && (
          <button className="btn btn--ghost btn--sm" onClick={() => void chooseDownloadDir()}>
            {downloadDir ? '更换目录' : '选择文件夹'}
          </button>
        )}
      </div>

      {downloads.length ? (
        <div className="dl-list">
          {downloads.map((t) => <TaskRow task={t} key={t.id} />)}
        </div>
      ) : (
        <div className="download-empty">
          <div className="download-empty__icon"><Download size={30} /></div>
          <h3>下载队列是空的</h3>
          <p>在「全局搜索」或「榜单」里点歌曲右侧的下载按钮，即可把歌曲加入这里。</p>
          <button className="btn btn--ghost btn--sm" onClick={() => setView('plugins')}>
            前往音源管理 <ArrowRight size={15} />
          </button>
        </div>
      )}

      <div className="section">
        <div className="section-head">
          <div>
            <h2>任务闭环</h2>
            <span className="section-sub">加入 → 解析直链 → 下载（真实进度）→ 完成并入库</span>
          </div>
        </div>
        <div className="flow-grid">
          {STEPS.map((step, i) => {
            const Icon = step.icon
            return (
              <div className="flow-card" key={step.title}>
                <span className="flow-card__num">0{i + 1}</span>
                <span className="flow-card__icon"><Icon size={20} /></span>
                <strong>{step.title}</strong>
                <p>{step.desc}</p>
                {i < STEPS.length - 1 && <ArrowRight className="flow-card__arrow" size={18} />}
              </div>
            )
          })}
        </div>
      </div>

      <div className="info-banner info-banner--quiet">
        <Info size={17} />
        <span>
          媒体字节由前端 <code>fetch</code> 逐块读取（统一进度、超时与取消），
          Tauri 模式交由 Rust <code>write_binary_file</code> 写入你指定的目录；
          完成后复用与「选择文件夹」相同的 Track 模型登记进曲库。
          总字节约 {formatSize(downloads.reduce((n, t) => n + t.received, 0))}。
        </span>
      </div>
    </div>
  )
}
