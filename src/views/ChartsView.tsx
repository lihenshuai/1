import { useEffect } from 'react'
import { ArrowRight, Flame, Info, Loader2, Puzzle, RotateCw, Sparkles, TrendingUp } from 'lucide-react'
import OnlineSongList from '../components/OnlineSongList'
import { CHARTS } from '../lib/constants'
import { usePlayerStore } from '../store/usePlayerStore'

const CHART_ICONS = { flame: Flame, sparkles: Sparkles, trending: TrendingUp }

export default function ChartsView() {
  const selectedChart = usePlayerStore((s) => s.selectedChart)
  const selectChart = usePlayerStore((s) => s.selectChart)
  const setView = usePlayerStore((s) => s.setView)
  const plugins = usePlayerStore((s) => s.plugins)
  const charts = usePlayerStore((s) => s.charts)
  const loadChart = usePlayerStore((s) => s.loadChart)
  const importDemoPlugin = usePlayerStore((s) => s.importDemoPlugin)

  const chart = CHARTS.find((c) => c.id === selectedChart) ?? CHARTS[0]
  const ChartIcon = CHART_ICONS[chart.icon]
  const data = charts[chart.id]
  const enabled = plugins.filter((p) => p.enabled && p.status === 'ok')
  const withChart = enabled.filter((p) => p.capabilities.getChart)
  const pluginSig = plugins.map((p) => `${p.id}:${p.enabled}:${p.status}`).join('|')

  useEffect(() => {
    void loadChart(chart.id)
  }, [chart.id, pluginSig, loadChart])

  const loading = !!data?.loading
  const songs = data?.songs ?? []

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <span className="eyebrow"><ChartIcon size={13} /> CHARTS</span>
          <h1>榜单</h1>
          <p>每个榜单展示前 20 首 · 数据由已加载插件的 getChart() 提供</p>
        </div>
        {withChart.length > 0 && (
          <button className="btn btn--ghost btn--sm" onClick={() => void loadChart(chart.id, true)}>
            <RotateCw size={15} /> 刷新榜单
          </button>
        )}
      </div>

      <div className="chart-tabs">
        {CHARTS.map((c) => {
          const Icon = CHART_ICONS[c.icon]
          return (
            <button
              key={c.id}
              className={`chart-tab ${c.id === chart.id ? 'is-active' : ''}`}
              onClick={() => selectChart(c.id)}
              type="button"
            >
              <Icon size={16} /> {c.name}
            </button>
          )
        })}
      </div>

      {enabled.length === 0 ? (
        <div className="info-banner">
          <Info size={17} />
          <span>
            <strong>{chart.name}</strong> · {chart.subtitle}。榜单骨架已就绪，
            导入音源插件后即可渲染真实的 20 首歌曲，并支持点击播放 / 加入下载队列。
          </span>
          <button className="text-btn" onClick={() => setView('plugins')}>
            管理音源 <ArrowRight size={14} />
          </button>
        </div>
      ) : withChart.length === 0 ? (
        <div className="info-banner">
          <Info size={17} />
          <span>已安装的音源插件都没有实现 <code>getChart()</code>，因此榜单暂无数据。搜索与播放仍可正常使用。</span>
          <button className="text-btn" onClick={() => void importDemoPlugin()}>
            导入示例音源 <ArrowRight size={14} />
          </button>
        </div>
      ) : (
        <div className="info-banner">
          <Info size={17} />
          <span>
            <strong>{chart.name}</strong> · {chart.subtitle} · 数据来自{' '}
            <strong>{(data?.sources.length ? data.sources : withChart.map((p) => p.name)).join('、')}</strong>
            {songs.length ? `，共 ${songs.length} 首` : ''}。点击行播放，或点右侧下载按钮加入队列。
          </span>
        </div>
      )}

      {data?.errors && data.errors.length > 0 && (
        <div className="call-error">
          {data.errors.map((e) => (
            <span key={e.pluginId}>{e.pluginName}：{e.message}</span>
          ))}
        </div>
      )}

      <div className="panel chart-panel">
        <div className="chart-panel__head">
          <span style={{ background: chart.gradient }}><ChartIcon size={20} /></span>
          <div>
            <strong>{chart.name}</strong>
            <small>TOP 20 · {enabled.length ? (loading ? '正在获取…' : `${songs.length} 首`) : '等待插件数据'}</small>
          </div>
          {!enabled.length && <em>LOCAL ONLY</em>}
        </div>

        {enabled.length === 0 ? (
          <div className="chart-skeleton" aria-hidden="true">
            {Array.from({ length: 20 }, (_, i) => (
              <div className="chart-skeleton__row" key={i}>
                <span className="chart-skeleton__rank">{String(i + 1).padStart(2, '0')}</span>
                <span className="chart-skeleton__art" />
                <span className="chart-skeleton__lines">
                  <i style={{ width: `${36 + ((i * 13) % 42)}%` }} />
                  <i style={{ width: `${24 + ((i * 7) % 26)}%` }} />
                </span>
                <span className="chart-skeleton__time" />
                <Puzzle size={14} className="chart-skeleton__lock" />
              </div>
            ))}
          </div>
        ) : withChart.length === 0 ? (
          <div className="song-empty">该插件未提供榜单数据</div>
        ) : (
          <OnlineSongList
            songs={songs}
            ranked
            loading={loading}
            emptyText={loading ? '正在获取榜单…' : '榜单暂时没有数据，点右上角刷新试试'}
          />
        )}
        {loading && <div className="searching-hint"><Loader2 size={13} className="spin" /> 正在向音源插件请求榜单…</div>}
      </div>
    </div>
  )
}
