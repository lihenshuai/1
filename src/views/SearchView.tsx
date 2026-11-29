import { useEffect } from 'react'
import { ArrowRight, Globe2, Loader2, Music2, Puzzle, RotateCw, Search } from 'lucide-react'
import OnlineSongList from '../components/OnlineSongList'
import TrackList from '../components/TrackList'
import { usePlayerStore } from '../store/usePlayerStore'

export default function SearchView() {
  const query = usePlayerStore((s) => s.searchQuery)
  const tracks = usePlayerStore((s) => s.tracks)
  const plugins = usePlayerStore((s) => s.plugins)
  const online = usePlayerStore((s) => s.online)
  const runOnlineSearch = usePlayerStore((s) => s.runOnlineSearch)
  const importDemoPlugin = usePlayerStore((s) => s.importDemoPlugin)
  const setView = usePlayerStore((s) => s.setView)

  const kw = query.trim().toLowerCase()
  const local = kw
    ? tracks.filter((t) =>
        `${t.title} ${t.artist} ${t.album} ${t.fileName}`.toLowerCase().includes(kw),
      )
    : []

  const enabledCount = plugins.filter((p) => p.enabled && p.status === 'ok').length
  const pluginSig = plugins.map((p) => `${p.id}:${p.enabled}:${p.status}`).join('|')

  // 防抖触发全网搜索；插件增删/启停后自动重搜
  useEffect(() => {
    const timer = window.setTimeout(() => void runOnlineSearch(query), 320)
    return () => window.clearTimeout(timer)
  }, [query, pluginSig, runOnlineSearch])

  const searching = online.loading || (!!query.trim() && online.query !== query.trim())
  const onlineSongs = online.query === query.trim() ? online.songs : []

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <span className="eyebrow"><Search size={13} /> GLOBAL SEARCH</span>
          <h1>搜索「{query}」</h1>
          <p>
            本地曲库命中 {local.length} 首 · 全网 {onlineSongs.length} 首 ·{' '}
            {enabledCount ? `已接入 ${enabledCount} 个音源` : '未安装音源插件'}
          </p>
        </div>
      </div>

      {/* ---------- 本地结果 ---------- */}
      {local.length ? (
        <div className="panel section-panel">
          <div className="panel__title"><Music2 size={16} /> 本地曲库 <em>{local.length}</em></div>
          <TrackList tracks={local} />
        </div>
      ) : (
        <div className="search-empty search-empty--slim">
          <strong>本地曲库没有匹配「{query}」的歌曲</strong>
          <span>{tracks.length ? '看看下面的全网结果，或换个关键词。' : '先选择一个音乐文件夹，本地曲库才会有内容。'}</span>
        </div>
      )}

      {/* ---------- 全网结果 ---------- */}
      <div className="section">
        <div className="section-head">
          <div>
            <h2><Globe2 size={18} /> 全网结果</h2>
            <span className="section-sub">
              {enabledCount
                ? `来自 ${online.sources.length || enabledCount} 个音源插件 · 8 秒超时 · 错误隔离`
                : '应用本体不内置任何在线音源接口'}
            </span>
          </div>
          {enabledCount > 0 && (
            <button className="text-btn" onClick={() => void runOnlineSearch(query)}>
              <RotateCw size={14} /> 重新搜索
            </button>
          )}
        </div>

        {online.errors.length > 0 && (
          <div className="call-error">
            {online.errors.map((e) => (
              <span key={e.pluginId}>{e.pluginName}：{e.message}</span>
            ))}
          </div>
        )}

        {!enabledCount ? (
          <div className="plugin-cta">
            <div className="plugin-cta__icon"><Puzzle size={24} /></div>
            <div className="plugin-cta__text">
              <strong>全网搜索尚未启用</strong>
              <span>
                在「音源管理」导入插件后，这里会并发调用各插件的 <code>search(keyword)</code>，
                与本地结果合并展示。应用本体不内置任何音源接口。
              </span>
            </div>
            <div className="plugin-cta__ops">
              <button className="btn btn--ghost btn--sm" onClick={() => setView('plugins')}>
                音源管理 <ArrowRight size={15} />
              </button>
              <button className="btn btn--primary btn--sm" onClick={() => void importDemoPlugin()}>
                导入示例音源
              </button>
            </div>
          </div>
        ) : (
          <div className="panel section-panel">
            <OnlineSongList
              songs={onlineSongs}
              loading={searching}
              emptyText={
                searching
                  ? '正在搜索…'
                  : '没有找到匹配的歌曲，换个关键词试试'
              }
            />
            {searching && (
              <div className="searching-hint"><Loader2 size={13} className="spin" /> 正在向音源插件请求结果…</div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
