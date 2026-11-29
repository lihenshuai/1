# Cadence 音源插件规范 v1（规范 + 已实现说明）

> 本文档定义了「插件化多音源」的接口契约与调用约定。**Phase 2/3 已按此规范实现并跑通**，
> 应用本体**不内置任何音源接口**，未安装插件时是一台纯本地播放器。
> Phase 4 追加的播放队列、均衡器与 ID3 封面，Phase 5 的 ID3 元数据回填、自定义 EQ 预设、
> 队列拖拽排序，Phase 6 的收藏与自建歌单，Phase 7 的歌单 / 收藏 / EQ 预设导入导出，
> 以及 Phase 8 的 Media Session 系统媒体集成，均为纯本地能力，**不改变本规范中的任何插件契约**（现有插件无需修改）。
> 完整类型定义见 `src/types/index.ts`。

---

## 1. 设计目标与边界

| 目标 | 说明 | 实现位置 |
| --- | --- | --- |
| 本体纯净 | 未安装插件时，Cadence 是 100% 本地播放器，不发起任何音乐平台请求 | `plugins/registry.ts` 空表即不调用 |
| 插件自治 | 一个插件就是一个 ES Module `.js` 文件，自己决定访问哪个服务、如何鉴权 | 由插件自身负责 |
| 只加载与调用 | 应用负责读入文本、求值、校验导出、按契约调用、超时与错误隔离 | `plugins/registry.ts` + `call.ts` |
| 责任归属 | 插件指向哪些音源、是否具备合法访问权，由使用者自行负责 | 合规声明见第 9 节 |
| 不卡死 | 任何调用都必须带超时；单个插件失败不影响本地播放与其他插件 | `plugins/util.ts#withTimeout` |

**明确不做**：不内置、不破解、不绕过任何平台的 VIP / 付费 / 加密接口；不提供指向具体平台的插件；不收集、不上传用户曲库信息。

---

## 2. 插件是什么

一个符合 **ES Module** 语法的 JavaScript 文本文件（`.js` / `.mjs`），通过以下两种方式导入：

1. **URL**：填入 `https://.../my-source.js`，应用 `fetch` 文本（8 秒超时）
2. **本地文件**：选择本机 `.js` 文件，读取文本

导入来源、插件标识、启用状态与**源码文本**记录在 `localStorage`（`cadence.plugins`）。存源码而非仅存 URL，是为了重启后即使原 URL 失效也能重建模块；单插件上限 512 KB。插件内容不缓存到云端。

> 约定使用 ESM `export`，不使用 CommonJS / `require`；不依赖 Node.js 内置模块。
> 也兼容 `export default { meta, search, ... }` 写法（加载器会展开 default）。

---

## 3. 类型契约

完整定义见 `src/types/index.ts`，此处为带注释的副本。

```ts
/** 插件返回的歌曲（会被归一化为应用内部的 Track / OnlineSong） */
interface PluginSong {
  id: string          // 插件内唯一，建议用平台自身 id
  title: string
  artist: string
  album?: string
  duration?: number   // 秒
  cover?: string      // 封面 URL，可为空（回落生成式封面）
}

/** 可播放的媒体地址 */
interface MediaSource {
  url: string                       // 直链
  headers?: Record<string, string>  // 需要的请求头（由插件自行保证合法性）
  mimeType?: string
}

interface LyricsResult {
  lrc?: string    // LRC 文本，优先
  plain?: string  // 纯文本歌词，兜底
}

interface SourcePlugin {
  meta: {
    id: string          // 唯一标识，重复导入时按 id 覆盖
    name: string
    version: string
    description?: string
  }

  /** 全局搜索：关键词 -> 歌曲列表 */
  search(keyword: string): Promise<PluginSong[]>

  /** 把搜索/榜单结果解析为可播放地址（点击播放时调用，不要提前批量解析） */
  getMediaSource(song: PluginSong): Promise<MediaSource>

  /** 在线歌词（可选）。仅当本地同名 .lrc 不存在时才调用 */
  getLyrics?(song: PluginSong): Promise<LyricsResult>

  /** 榜单前 20 首（可选）。chartId: 'hot' | 'new' | 'soaring' */
  getChart?(chartId: string): Promise<PluginSong[]>
}
```

### 必需 / 可选导出

| 导出 | 必需 | 缺失时的行为 |
| --- | --- | --- |
| `meta` | ✅ | 拒绝导入，提示「插件缺少 meta」 |
| `search` | ✅ | 拒绝导入，提示「插件缺少 search()」 |
| `getMediaSource` | ✅ | 拒绝导入，提示「插件缺少 getMediaSource()」 |
| `getLyrics` | ❌ | 在线歌词功能对该插件不可用，卡片上对应能力标签置灰 |
| `getChart` | ❌ | 榜单页显示「已安装的插件都没有实现 getChart()」 |

---

## 4. 加载流程（已实现）

```
导入入口（PluginsView）
   │
   ├─ 1. 读入文本：URL fetch（AbortController 8s）/ 本地 .js File.text()
   ├─ 2. 体积检查：new Blob([text]).size ≤ 512 KB，空文本拒绝
   ├─ 3. ESM 求值：URL.createObjectURL(new Blob([text], {type:'text/javascript'}))
   │       → await import(/* @vite-ignore */ blobUrl)       [8s 超时]
   │       → URL.revokeObjectURL(blobUrl)（模块已求值，撤销不影响使用）
   ├─ 4. 校验 meta.id/name、search、getMediaSource；记录四项能力
   ├─ 5. 按 meta.id 覆盖/新增，写入 localStorage，模块存入内存 Map
   └─ 6. 清空派生的搜索/榜单缓存，让新插件立即生效
```

**约束（均已落实）**：

- 动态 `import` 使用 `blob:` URL，避免 `eval`；Tauri 端 `app.security.csp = null`（当前配置即如此）。
- 导入阶段**不执行**任何插件函数，只做静态导出校验，防止「导入即联网」。
- 插件在应用上下文中运行，属于使用者主动安装的代码；应用不把插件内容发送到任何第三方。
- **启动恢复** `hydratePlugins()`：逐个重新求值启用的插件，单个失败只把该记录标为 `error` 并显示原因，不影响启动与其它插件。
- **启停** `setPluginEnabled()`：停用即从内存模块表移除，所有调用立即停止；重新启用会异步恢复模块。

---

## 5. 调用约定（已实现：`src/plugins/call.ts`）

统一封装 `callMethod(slot, method, args)`：

| 约定 | 值 / 行为 |
| --- | --- |
| 超时 | **8 秒**（`Promise.race` 式 `withTimeout`），超时抛 `method 超时（8 秒）` |
| 并发 | 全局最多 4 个、同一插件最多 2 个并发调用；用等待队列唤醒，无忙等 |
| 错误隔离 | 单个插件抛错只让该来源结果为空 + 错误条目 + Toast，不中断本地播放与其他插件 |
| 结果归一化 | 过滤掉 `id/title/artist` 缺失项；`duration` 转数字；`cover` 为空则回落生成式封面；单插件结果上限 60（榜单 20） |
| 去重合并 | 多插件搜索按 `title+artist` 归一化去重；榜单按来源**交替合并**后取前 20，保证多插件都有展示机会 |
| 重试 | 不自动重试（避免对音源造成压力）；用户可手动点「重新搜索」/「刷新榜单」 |
| 日志 | 不在界面记录请求内容；错误只展示插件名与错误文本 |

### 播放链路（已实现）

```
用户点击在线歌曲（搜索页 / 榜单页）
  → 先把该曲注册为 Track（source:'plugin'）加入播放列表，让播放条与正在播放页即时有内容
  → callPlugin(pluginId, 'getMediaSource', song)     [8s 超时]
  → 得到 MediaSource.url，写回 Track.mediaUrl
  → resolveMediaUrl() 对在线曲目直通返回该 URL，跳过本地读盘
  → AudioEngine.load(url) + play()（跨域直链可播放，频谱可能降级）
  → 失败：Toast「无法播放《…》：具体原因」，本地曲库照常播放
```

> 跨域媒体会导致 `AnalyserNode` 静音。已处理：频谱组件在拿不到有效音频数据时降级为节奏化动态波形，
> 正在播放页标注「在线音源 · 跨域直链可能无频谱数据」。同源直链（如示例插件）频谱完全正常。

### 歌词优先级（硬性约定，已实现）

```
1. 本地同名 .lrc          → 立即返回，不发任何网络请求，状态显示「本地 .lrc」
2. 插件 getLyrics(song)   → 仅当 1 不存在、且曲目来自插件、且插件实现了该导出
                             [8s 超时] 状态显示「在线歌词 · 插件」
3. 都没有 / 任何失败      → 「暂无歌词」，不阻塞播放
```

`plain` 纯文本歌词会按行转成等间隔时间轴用于高亮。第 2 步任何异常都静默返回 `null`，这就是「歌词获取失败不卡死」的保障。

---

## 6. 榜单与下载如何消费插件（已实现）

### 榜单

首页 3 个入口固定为 `hot` / `new` / `soaring`（UI 元数据在 `src/lib/constants.ts`）。
榜单页按当前选中 id 调用所有**启用了 getChart 的插件**，交替合并后取前 20 首渲染；结果按 chartId 缓存，切 tab 不重复请求，插件变化或点「刷新」时重新拉取。点击行：

- 播放按钮 → `getMediaSource` → 播放
- 下载按钮 → 加入下载队列

### 下载闭环（真实实现）

```
加入队列（PluginSong + 来源插件，自动去重）
  → resolveMedia() 解析直链                              [8s 超时]
  → fetch(url) + ReadableStream 逐块读取                 [真实字节进度，可 AbortSignal 取消]
  → 推断扩展名、清洗文件名「艺术家 - 标题.ext」
  ├─ Tauri：bytes → base64 → Rust write_binary_file(path) 写入用户指定目录
  └─ 浏览器：bytes → File 对象（内存曲库）+ Blob URL 供「另存到磁盘」
  → 用同一套 makeTrack() 构造 Track，追加进曲库（去重）
  → 任务状态 = done，Toast「下载完成，已加入曲库」，可直接在曲库播放
```

失败任务保留在队列中可「重试」；进行中可「取消」（abort 请求）；已完成可「清除」/「移除」/「另存」。
Tauri 下载目录由用户在「下载管理」里通过系统对话框选择并持久化，应用不擅自写入系统目录。
浏览器模式的字节下载同样受 8 秒超时封装影响的是解析阶段；`fetch` 自身由浏览器与 `AbortController` 管理。

> 为什么用「前端 fetch + Rust 只写盘」而不是 Rust 直接下载：
> 进度、超时、取消逻辑在两种运行模式完全一致，也不需要引入 `reqwest` 与证书链。
> 代价是 base64 约 33% 的传输膨胀，对单曲文件可接受。

---

## 7. 示例插件骨架（不指向任何真实平台）

```js
// my-source.js
export const meta = {
  id: 'my-source',
  name: '我的音源',
  version: '1.0.0',
  description: '指向我自己有权访问的服务',
}

const TIMEOUT = 8000

async function request(url) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT)
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) throw new Error('HTTP ' + res.status)
    return await res.json()
  } finally {
    clearTimeout(timer)   // 插件内部也要自带超时
  }
}

export async function search(keyword) {
  const data = await request(
    'https://example.invalid/search?q=' + encodeURIComponent(keyword),
  )
  return data.map((x) => ({
    id: String(x.id),
    title: x.name,
    artist: x.artist,
    duration: Number(x.duration) || 0,
  }))
}

export async function getMediaSource(song) {
  const data = await request(
    'https://example.invalid/media/' + encodeURIComponent(song.id),
  )
  return { url: data.url, headers: data.headers }
}

export async function getLyrics(song) {
  const data = await request(
    'https://example.invalid/lyric/' + encodeURIComponent(song.id),
  )
  return { lrc: data.lrc }
}

export async function getChart(chartId) {
  return search('chart:' + chartId)
}
```

> `example.invalid` 是保留域名，仅作占位。请替换为你自己有权访问的服务地址。

**可直接导入的现成示例**：`public/demo-plugins/cadence-demo.js`（本地虚构曲库，媒体指向 `public/demo-audio/` 下的同源 WAV，不访问任何在线音乐平台）。在「音源管理」点「导入示例音源」，或填 URL：

```
http://localhost:1420/demo-plugins/cadence-demo.js
```

---

## 8. 实现清单（已落地的文件）

| 文件 | 职责 |
| --- | --- |
| `src/plugins/registry.ts`（新增） | 导入、ESM 求值、导出校验、能力记录、持久化、启停、删除、启动恢复 |
| `src/plugins/call.ts`（新增） | 8s 超时、并发限制、错误隔离、结果归一化、`searchAll` / `getChartAll` / `resolveMedia` / `fetchLyrics` |
| `src/plugins/util.ts`（新增） | `withTimeout`、歌曲归一化、去重 |
| `src/lib/downloader.ts`（新增） | 带进度的字节流下载、扩展名/文件名推断、base64 编码 |
| `src/platform/{browser,tauri,index}.ts` | 新增 `saveDownloadedFile` / `chooseDownloadDir`；`mediaCache` 支持在线直链直通 |
| `src/store/usePlayerStore.ts` | 增加 `plugins` / `online` / `charts` / `downloads` / `downloadDir`；播放链路支持在线曲目；歌词三级优先级；下载任务状态机 |
| `src/views/PluginsView.tsx` | URL / 本地文件 / 示例三种导入、插件卡片、能力标签、启停开关、删除 |
| `src/views/SearchView.tsx` | 防抖合并「本地 + 全网」结果，来源标注、错误隔离提示、重新搜索 |
| `src/views/ChartsView.tsx` | 真实 TOP 20、三 tab 缓存、播放 / 加入下载、无插件时保留骨架 |
| `src/views/DownloadsView.tsx` | 任务队列状态机、真实进度条、目录设置、取消 / 重试 / 另存 / 移除 |
| `src/views/NowPlayingView.tsx` | 歌词来源标签（本地 / 在线 / 暂无）、在线音源频谱降级说明 |
| `src/styles/phase2.css`（新增） | 插件、在线列表、下载队列等全部新组件样式 |
| `src-tauri/src/commands.rs` | 新增 `write_binary_file`（base64 解码 + 落盘），注册于 `lib.rs` |

---

## 9. 验收路径（浏览器预览即可全跑通）

1. `npm run dev` → 打开 <http://localhost:1420>
2. 「音源管理」→「导入示例音源」→ 卡片显示 4 项能力全亮
3. 顶栏搜「潮汐」→ 本地 1 首 + 全网 1 首，点全网行的播放 → 出声、频谱跳动、显示「在线歌词 · 插件」
4. 「榜单」→ 三个 tab 各 20 首 → 刷新后仍正常
5. 任意在线歌曲点下载 → 「下载管理」进度 0→100% → 「已完成 · 已入库」→ 曲库数量 +1 → 曲库里双击可播放
6. 停用插件 → 全网结果清空、榜单回到骨架；重新启用 → 自动恢复

---

## 10. 合规声明

- 本规范只定义**接口形状与调用约定**，不提供、不推荐、不封装任何具体音乐平台的接口。
- 不内置、不破解、不绕过任何平台的付费 VIP / 加密 / 鉴权机制。
- 插件由使用者自行编写或导入，其访问目标与合法性由使用者负责。
- 应用本体不上传曲库、不回传插件内容、不做任何遥测。
- 随项目提供的示例插件为**本地虚构曲库**，仅用于演示机制，不指向任何真实平台。
