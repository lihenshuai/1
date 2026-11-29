import { useRef, useState } from 'react'
import {
  AlertTriangle,
  BookOpen,
  Code2,
  FileCode2,
  Info,
  Link2,
  Loader2,
  Plus,
  Puzzle,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { usePlayerStore } from '../store/usePlayerStore'

const CONTRACT = [
  ['meta', '—', '{ id, name, version }', '插件标识与版本'],
  ['search(keyword)', 'string', 'Promise<PluginSong[]>', '全局搜索'],
  ['getMediaSource(song)', 'PluginSong', 'Promise<MediaSource>', '解析可播放地址'],
  ['getLyrics(song)', 'PluginSong', 'Promise<LyricsResult>', '在线歌词（可选）'],
  ['getChart(chartId)', 'string', 'Promise<PluginSong[]>', '榜单前 20 首（可选）'],
]

const EXAMPLE = `// my-source.js —— 插件骨架（不指向任何真实平台）
export const meta = {
  id: 'my-source',
  name: '我的音源',
  version: '1.0.0',
}

const TIMEOUT = 8000                     // 所有网络请求必须带超时
async function request(url) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT)
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) throw new Error('HTTP ' + res.status)
    return await res.json()
  } finally { clearTimeout(timer) }
}

export async function search(keyword) {
  const data = await request('https://example.invalid/search?q=' + encodeURIComponent(keyword))
  return data.map(x => ({ id: String(x.id), title: x.name, artist: x.artist }))
}

export async function getMediaSource(song) {
  const data = await request('https://example.invalid/media/' + encodeURIComponent(song.id))
  return { url: data.url, headers: data.headers }
}

export async function getLyrics(song) { /* 返回 { lrc } 或 { plain } */ }
export async function getChart(chartId) { return search('chart:' + chartId) }`

const CAP_LABELS: Record<string, string> = {
  search: '搜索',
  getMediaSource: '解析',
  getLyrics: '歌词',
  getChart: '榜单',
}

export default function PluginsView() {
  const plugins = usePlayerStore((s) => s.plugins)
  const importPluginUrl = usePlayerStore((s) => s.importPluginUrl)
  const importPluginFile = usePlayerStore((s) => s.importPluginFile)
  const importDemoPlugin = usePlayerStore((s) => s.importDemoPlugin)
  const togglePlugin = usePlayerStore((s) => s.togglePlugin)
  const removePlugin = usePlayerStore((s) => s.removePlugin)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState<'' | 'url' | 'file' | 'demo'>('')
  const fileRef = useRef<HTMLInputElement>(null)

  const run = async (kind: 'url' | 'file' | 'demo', fn: () => Promise<boolean>) => {
    setBusy(kind)
    const ok = await fn()
    if (ok && kind === 'url') setUrl('')
    setBusy('')
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <span className="eyebrow"><Puzzle size={13} /> SOURCE PLUGINS</span>
          <h1>音源管理</h1>
          <p>应用本体不内置任何音源接口 · 插件指向哪些服务由你自己决定</p>
        </div>
        <button
          className="btn btn--ghost btn--sm"
          disabled={!!busy}
          onClick={() => void run('demo', importDemoPlugin)}
        >
          {busy === 'demo' ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
          导入示例音源
        </button>
      </div>

      {/* ---------- 导入面板 ---------- */}
      <div className="plugin-import">
        <div className="plugin-import__head">
          <Plus size={17} />
          <strong>导入音源插件</strong>
          <span>ES Module .js · 上限 512 KB · 导入时只校验导出、不执行任何函数</span>
        </div>
        <div className="plugin-import__row">
          <div className="plugin-import__field">
            <Link2 size={16} />
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && url.trim() && !busy) {
                  void run('url', () => importPluginUrl(url.trim()))
                }
              }}
              placeholder="https://example.com/my-source.js"
              spellCheck={false}
              aria-label="插件 URL"
            />
          </div>
          <button
            className="btn btn--primary btn--sm"
            disabled={!url.trim() || !!busy}
            onClick={() => void run('url', () => importPluginUrl(url.trim()))}
          >
            {busy === 'url' ? <Loader2 size={15} className="spin" /> : <Plus size={15} />}
            从 URL 导入
          </button>
        </div>
        <div className="plugin-import__foot">
          <input
            ref={fileRef}
            type="file"
            accept=".js,.mjs"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void run('file', () => importPluginFile(f))
              e.target.value = ''
            }}
          />
          <button
            className="text-btn"
            disabled={!!busy}
            onClick={() => fileRef.current?.click()}
          >
            <FileCode2 size={15} /> 从本地 .js 文件导入
          </button>
          <span className="plugin-import__hint">
            示例音源是项目自带的本地虚构曲库，不访问任何在线音乐平台。
          </span>
        </div>
      </div>

      {/* ---------- 已安装插件 ---------- */}
      <div className="section">
        <div className="section-head">
          <div>
            <h2>已安装音源（{plugins.length}）</h2>
            <span className="section-sub">启用后自动接入全局搜索、榜单、在线歌词与下载</span>
          </div>
        </div>
        {plugins.length ? (
          <div className="plugin-list">
            {plugins.map((p) => (
              <div className={`plugin-card ${p.status === 'error' ? 'is-error' : ''}`} key={p.id}>
                <div className="plugin-card__icon"><Puzzle size={20} /></div>
                <div className="plugin-card__body">
                  <div className="plugin-card__title">
                    <strong>{p.name}</strong>
                    <em>v{p.version}</em>
                    <code>{p.id}</code>
                    {p.status === 'error' && <span className="plugin-card__bad">加载失败</span>}
                    {!p.enabled && <span className="plugin-card__off">已停用</span>}
                  </div>
                  {p.description && <p className="plugin-card__desc">{p.description}</p>}
                  <p className="plugin-card__origin" title={p.origin}>来源：{p.origin}</p>
                  <div className="plugin-card__caps">
                    {Object.entries(CAP_LABELS).map(([k, label]) => (
                      <span
                        key={k}
                        className={`cap-pill ${p.capabilities[k as keyof typeof p.capabilities] ? 'is-on' : ''}`}
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                  {p.error && (
                    <p className="plugin-card__err"><AlertTriangle size={13} /> {p.error}</p>
                  )}
                </div>
                <div className="plugin-card__ops">
                  <label className="switch" title={p.enabled ? '停用' : '启用'}>
                    <input
                      type="checkbox"
                      checked={p.enabled}
                      onChange={() => togglePlugin(p.id)}
                      aria-label={`${p.enabled ? '停用' : '启用'} ${p.name}`}
                    />
                    <span />
                  </label>
                  <button
                    className="icon-btn icon-btn--tiny"
                    onClick={() => removePlugin(p.id)}
                    title="移除插件"
                    aria-label={`移除 ${p.name}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="plugin-empty">
            <div className="plugin-empty__icon"><Puzzle size={30} /></div>
            <div>
              <h3>还没有安装任何音源插件</h3>
              <p>
                现在 Cadence 是一台纯粹的本地播放器。点右上角「导入示例音源」即可体验完整链路，
                或填入你自己有权访问的插件 URL / 本地 .js 文件。
              </p>
            </div>
            <span className="phase-pill">LOCAL ONLY</span>
          </div>
        )}
      </div>

      {/* ---------- 契约与说明 ---------- */}
      <div className="section">
        <div className="section-head">
          <div>
            <h2>插件契约</h2>
            <span className="section-sub">完整规范见 docs/PLUGIN_SPEC.md</span>
          </div>
        </div>
        <div className="panel contract-panel">
          <div className="contract-row contract-row--head">
            <span>导出</span><span>入参</span><span>返回</span><span>用途</span>
          </div>
          {CONTRACT.map((row) => (
            <div className="contract-row" key={row[0]}>
              <code>{row[0]}</code>
              <span>{row[1]}</span>
              <span className="contract-row__type">{row[2]}</span>
              <span>{row[3]}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="two-col">
        <div className="info-card">
          <div className="info-card__head"><ShieldCheck size={18} /> 边界与安全</div>
          <ul>
            <li>应用只负责加载插件、调用导出函数，不内置、不破解任何平台的付费 VIP 接口。</li>
            <li>插件指向的音源由使用者自行负责，需确保自己有合法访问权。</li>
            <li>每次调用 8 秒超时 + 错误隔离，单个插件失败不影响本地播放与其他插件。</li>
            <li>本地 .lrc 歌词优先；在线歌词仅在本地缺失时作为兜底。</li>
          </ul>
        </div>
        <div className="info-card">
          <div className="info-card__head"><BookOpen size={18} /> 加载流程（已实现）</div>
          <ol>
            <li>从 URL（8 秒超时）或本地文件读入 .js 文本，限制 512 KB</li>
            <li>以 blob: URL + 原生 ESM 动态 import 求值，校验 meta 与必需导出</li>
            <li>源码存入 localStorage，重启后自动恢复模块（不缓存到云端）</li>
            <li>调用统一封装：超时、并发上限、结果归一化、按标题+艺术家去重</li>
          </ol>
        </div>
      </div>

      <details className="code-block">
        <summary><Code2 size={16} /> 查看插件骨架示例</summary>
        <pre><code>{EXAMPLE}</code></pre>
      </details>

      <div className="info-banner info-banner--quiet">
        <Info size={17} />
        <span>
          现成可导入的示例在 <code>public/demo-plugins/cadence-demo.js</code>；
          类型契约见 <code>src/types/index.ts</code>，规范见 <code>docs/PLUGIN_SPEC.md</code>。
        </span>
      </div>
    </div>
  )
}
