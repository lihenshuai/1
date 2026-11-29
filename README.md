# Cadence · 本地优先的个人音乐播放器

> Tauri 2 + React 18 + TypeScript + Vite · Canvas/Web Audio 频谱 · 插件化音源架构

**当前交付：Phase 1 + Phase 2/3 + Phase 4 + Phase 5 + Phase 6 + Phase 7 + Phase 8 全部实现并跑通。**
应用本体**不内置任何在线音源接口**：未安装插件时是一台纯本地播放器；安装插件后，全局搜索、榜单、在线歌词与下载队列才接上你自己的音源。Phase 4 追加了播放队列 / 稍后播放、10 段均衡器与 MP3 内嵌封面；Phase 5 追加了 ID3 文本元数据回填、均衡器自定义预设与队列拖拽排序；Phase 6 追加了收藏与自建歌单；Phase 7 追加了歌单 / 收藏 / EQ 预设的版本化 JSON 导入导出；Phase 8 追加了 Media Session 系统媒体集成（锁屏 / 通知栏显示与全局媒体键）——均为纯本地能力，与插件无关。

---

## 一、快速开始

### 方式 A：浏览器预览（最快，30 秒看到界面）

不需要 Rust 编译链，适合先确认界面与完整链路。

```bash
cd cadence-player
npm install
npm run dev
```

打开 <http://localhost:1420>，五步体验完整闭环（阶段交付见文末「阶段规划」）：

1. **本地播放**：点右上角「选择文件夹」→ 选项目自带的 `sample-music/`（4 首示例音频，其中 `Lumen - 内嵌封面示例.mp3` 带 ID3 封面，另有 1 个 `.lrc`）→ 双击任意歌曲 → 切到「正在播放」看黑胶与频谱。
2. **装上音源**：进「音源管理」→ 点右上角**「导入示例音源」**（或填 URL `http://localhost:1420/demo-plugins/cadence-demo.js`）→ 插件出现在已安装列表。
3. **全网 / 榜单 / 下载**：顶栏搜「潮汐」→ 全网结果里点播放或下载按钮 → 「榜单」页查看真实 TOP 20 → 「下载管理」看进度跑完并自动入库。
4. **队列与均衡器**：曲库或搜索结果里点「加入队列」→ 播放条右侧队列图标查看 / 拖动排序 / 清空；点旁边的均衡器图标选预设或拖动 10 段推子，调好后可在「我的预设」里填名字保存，一键应用 / 删除。扫描示例文件夹还会从 MP3 内嵌标签自动回填标题 / 艺术家 / 专辑。
5. **收藏、歌单与备份**：曲库或全网结果里点爱心收藏 → 侧栏「我喜欢的」查看 / 整单播放；点「加入歌单」图标选已有歌单或新建 → 侧栏「我的歌单」打开、重命名、删除。刷新后收藏与歌单都还在。在歌单页点「导入 / 导出」可把收藏、歌单与 EQ 预设打包成 JSON 备份，换设备时用「合并」或「覆盖」导入。播放时用键盘媒体键（或系统通知栏）即可暂停 / 切歌 / 跳转。

> 示例插件是**项目自带的本地虚构曲库**，媒体地址指向 `public/demo-audio/` 下的同源 WAV，不访问任何在线音乐平台。

### 方式 B：Tauri 桌面应用

前置依赖：

| 平台 | 需要 |
| --- | --- |
| 通用 | Node.js ≥ 18、Rust ≥ 1.90（`rustup`）、`npm` |
| Linux | `libwebkit2gtk-4.1-dev`、`libappindicator3-dev`、`librsvg2-dev`、`patchelf` |
| Windows | WebView2 Runtime（Win11 一般已自带）、MSVC 生成工具 |
| macOS | Xcode Command Line Tools |

Ubuntu / Debian：

```bash
sudo apt update
sudo apt install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf
```

启动与打包：

```bash
npm install
npm run tauri:dev      # 开发窗口，热更新
npm run tauri:build    # 产出安装包（在 src-tauri/target/release/bundle/）
```

> `tauri:dev` 会自动先起 Vite dev server（端口 1420），再打开原生窗口。
> 只想验证前端可随时用 `npm run dev`；`npm run build` 会做 TypeScript 检查并产出 `dist/`。
> 两种运行方式走同一套业务代码，差异只在 `src/platform/` 适配层。**改代码热更新，不需要重启任何服务**。

---

## 二、验收自查（Phase 1 + 2/3 + 4 + 5 + 6 + 7 + 8）

| 验收项 | 怎么验证 | 对应实现 |
| --- | --- | --- |
| 能运行、扫描文件夹后播放 | 选 `sample-music/`，列表出现 3 首，双击后底部进度条走动 | `src/platform/*`、`src/store/usePlayerStore.ts` |
| 界面正常、频谱随音乐跳动 | 切到「正在播放」，黑胶旋转，底部频谱柱随鼓点起伏 | `src/audio/engine.ts`、`src/components/Spectrum.tsx` |
| 深浅主题 | 顶栏太阳/月亮图标切换，刷新后保持 | `src/styles/theme.css`、`src/lib/persist.ts` |
| **导入合法插件 URL 后搜索能出结果** | 「音源管理」填 URL → 顶栏搜「潮汐」→ 全网结果出现，点播放能出声 | `src/plugins/registry.ts`、`call.ts`、`views/SearchView.tsx` |
| **榜单渲染真实 TOP 20** | 装插件后进「榜单」，三个 tab 各 20 首，可播放 / 加入下载 | `views/ChartsView.tsx`、`plugins/call.ts#getChartAll` |
| **下载队列闭环** | 搜索结果点下载 → 「下载管理」看进度 0→100% → 状态「已完成 · 已入库」→ 曲库数量 +1 | `views/DownloadsView.tsx`、`lib/downloader.ts`、`src-tauri/src/commands.rs` |
| **歌词兜底不卡死** | 播本地有 `.lrc` 的歌显示「本地 .lrc」；播示例插件的歌显示「在线歌词 · 插件」 | `store/usePlayerStore.ts#playTrack`、`plugins/call.ts#fetchLyrics` |
| 插件机制有文档 | 见 `docs/PLUGIN_SPEC.md` + 页面内「插件契约」表格 | `docs/PLUGIN_SPEC.md` |
| **播放队列闭环** | 曲库行点「加入队列」→ 播放条右侧队列图标打开抽屉 → 上移/下移/移除 → 点「下一首」验证队列优先出队 → 切「最近播放」 | `store/usePlayerStore.ts#next`、`components/QueueDrawer.tsx` |
| **均衡器真实作用于音频** | 均衡器面板点「低音增强」→ 曲线低频抬升、推子数值变化；点「已开启」旁路后曲线拉平；刷新后设置保持 | `audio/eq.ts`、`audio/engine.ts#setEq`、`components/EQPanel.tsx` |
| **MP3 内嵌封面** | 扫描含 `Lumen - 内嵌封面示例.mp3` 的文件夹 → 曲库第 4 行显示真实彩色封面（其余为生成式占位） | `lib/id3.ts`、`platform/*#readFileHead`、`src-tauri/src/commands.rs#read_file_head` |
| **ID3 元数据回填** | 扫描后提示「已从内嵌标签补全 1 首歌曲信息」；该 MP3 专辑由「本地曲库」变为「Cadence 示例曲库」（标题/艺术家取自标签覆盖文件名推断） | `lib/id3.ts#parseId3Meta`、`store/usePlayerStore.ts#enrichMetadata` |
| **EQ 自定义预设** | 均衡器调好推子 → 填名字点「保存」→ 出现在「我的预设」并可一键应用；刷新后仍在；删除后消失 | `lib/persist.ts#loadCustomEqPresets`、`components/EQPanel.tsx`、`store/usePlayerStore.ts#saveCustomEq` |
| **队列拖拽排序** | 加入 3 首 → 播放条队列图标打开抽屉 → 按住左侧手柄拖动改变顺序；底部提示「拖动排序」；上移/下移按钮仍可用 | `components/QueueDrawer.tsx`、`store/usePlayerStore.ts#moveQueueItemTo` |
| **收藏闭环** | 曲库/全网结果点爱心收藏 → 侧栏「我喜欢的」出现该歌且带角标 → 播放全部/移除；刷新后收藏仍在；曲库未重新扫描时移除收藏依然可用 | `components/FavoriteButton.tsx`、`views/FavoritesView.tsx`、`store/usePlayerStore.ts#toggleFavorite/removeFavorite` |
| **自建歌单闭环** | 「我的歌单」新建 → 曲库行「加入歌单」下拉选歌单（或就地新建）→ 打开歌单看到曲目 → 播放全部（队首播放+其余入队）、重命名、移除、删除；刷新后保留 | `views/PlaylistsView.tsx`、`components/AddToPlaylistButton.tsx`、`lib/persist.ts#loadPlaylists` |
| **导出备份** | 歌单页「导入 / 导出」→ 点「下载备份文件」→ 得到 `cadence-playlists-时间戳.json`，含收藏 / 歌单 / EQ 预设且版本为 1；歌单详情「导出」只导出单个歌单 | `lib/backup.ts#buildBackup/downloadBackup`、`components/ImportDialog.tsx` |
| **导入合并 / 覆盖** | 选备份 → 预览显示「N 收藏 / N 歌单 / N 首 / N EQ 预设」→ 合并：按 id 去重、冲突以备份为准、新增项保留；覆盖：完全替换；刷新后保留 | `store/usePlayerStore.ts#importBackup`、`lib/backup.ts#parseBackup` |
| **导入容错** | 拖入坏 JSON 提示「文件不是有效的 JSON」、非 Cadence 文件提示「这不是 Cadence 的歌单备份文件」；脏字段被规整而非污染状态 | `lib/backup.ts#parseBackup`、`lib/persist.ts#normalize*` |
| **系统媒体集成** | 播放后系统媒体控制中心 / 锁屏显示曲名、艺术家、专辑与封面；键盘媒体键「下一首」切歌、「暂停/播放」切换状态、`seekto` 跳转到指定秒、`seekbackward/forward` 相对跳转；清空曲库后元数据清空；不支持的浏览器静默降级无报错 | `lib/mediaSession.ts`、`App.tsx` 媒体会话桥接 |

### 界面预览

| 深色首页 | 正在播放（黑胶 + 频谱） | 浅色首页 |
| --- | --- | --- |
| ![深色首页](preview/01-home-dark.png) | ![正在播放](preview/02-now-playing-dark.png) | ![浅色首页](preview/03-home-light.png) |

Phase 2/3 页面预览：`preview/06-plugins-installed.png`、`07-search-online.png`、`08-charts-live.png`、`09-downloads.png`。
Phase 4 预览：`preview/11-library-id3-cover.png`（内嵌封面）、`12-queue-drawer.png` / `15-queue-light.png`（队列）、`13-eq-panel.png` / `14-eq-light.png`（均衡器）。
Phase 5 预览：`preview/16-library-id3-meta-dark.png`（元数据回填提示）、`17-eq-custom-preset-dark.png` / `19-eq-custom-preset-light.png`（自定义预设）、`18-queue-drag-dark.png`（拖拽排序）。
Phase 6 预览：`preview/20-favorites-dark.png`（我喜欢的）、`21-playlists-grid-light.png`（歌单总览）、`22-playlist-detail-light.png`（歌单详情）、`23-library-song-actions-dark.png` / `24-add-to-playlist-menu-dark.png`（收藏与加入歌单入口）。
Phase 7 预览：`preview/25-import-preview-dark.png`（导入预览 + 合并/覆盖）、`26-import-error-dark.png`（错误提示）、`27-import-preview-light.png`（浅色对话框）、`28-playlists-portability-light.png`（导入导出入口）。
Phase 8 预览：`preview/29-media-session-now-playing.png`（正在播放页，媒体会话曲目状态同步）。系统媒体控制中心由操作系统渲染，无法在应用内截图，已在浏览器实测元数据 / 媒体键链路。

其他已实现的功能：

- 播放模式循环切换（列表循环 → 单曲循环 → 随机）、音量/静音、上下一首、进度拖动
- **播放队列**：曲库 / 全网结果均可「下一首播放」或「加入队列」；抽屉内上移、下移、立即播放、移除、清空；队列优先于曲库顺序，播完自动出队；「最近播放」保留 60 条可回看重播
- **10 段均衡器**：31Hz~16kHz、±12dB、7 组预设 + 自定义、旁路开关、双击推子归零、RBJ 频响曲线实时绘制；设置持久化，重启后自动恢复到音频图；**Phase 5 起可把当前调音保存为命名预设（最多 50 个），一键应用 / 删除，持久化到 localStorage**
- **封面优先级**：插件外链 `cover` → 本地 MP3 的 ID3v2 内嵌图片 → 生成式渐变；支持 ID3v2.2/2.3/2.4、syncsafe、unsynchronisation、UTF-16 描述
- **ID3 文本元数据回填**：扫描本地 MP3 后异步读取内嵌标题 / 艺术家 / 专辑（TIT2·TPE1·TALB / v2.2 的 TT2·TP1·TAL），只覆盖解析到的字段，不阻塞扫描；取不到时保留文件名推断值
- **队列拖拽排序**：播放队列支持按住手柄拖动排序，保留上移 / 下移按钮作为可访问性替代
- **收藏与自建歌单**：本地或在线歌曲均可点爱心收藏，汇入「我喜欢的」；可创建多个自建歌单，在曲库/全网结果里通过「加入歌单」下拉收录；支持播放全部（队首即播、其余入队）、重命名、移除、删除；收藏与歌单持久化到 localStorage（**Phase 6**）
- **歌单导入导出（数据便携）**：把收藏 / 自建歌单 / 自定义 EQ 预设打包成版本化 JSON（v1）；导入前预览内容统计，可选「合并」（按 id 去重、冲突以备份为准、保留新增）或「覆盖」（完全替换）；歌单详情支持单歌单导出；脏数据与格式错误有校验和友好提示，文件读写用纯 Web API，浏览器与 Tauri 均可用（**Phase 7**）
- **系统媒体集成（Media Session）**：把当前曲名 / 艺术家 / 专辑 / 封面暴露给操作系统媒体控制中心与锁屏；支持全局媒体键播放 / 暂停 / 上一首 / 下一首 / 跳转（绝对 + 相对）；封面优先在线外链、本地用 canvas 生成式渐变、MP3 内嵌封面异步覆盖；不支持的浏览器静默降级（**Phase 8**）
- 主题、音量、播放模式、上次文件夹、下载目录、插件列表、EQ 设置、收藏与歌单本地持久化
- 同名 `.lrc` 本地歌词自动读取与逐行高亮；无本地歌词时 8 秒超时的在线歌词兜底
- 快捷键：`空格` 播放/暂停、`←/→` 快退/快进 5 秒、`⌘/Ctrl + ↑↓` 音量、`M` 静音、`Q` 队列、`E` 均衡器、`F` 收藏当前曲目、`⌘/Ctrl + K` 聚焦搜索、`Esc` 关闭抽屉 / 清空搜索；此外系统级**媒体键**（键盘 / 耳机 / 通知栏）也可控制播放 / 切歌 / 跳转（**Phase 8**）
- 生成式封面：按曲名哈希得到渐变色，不含任何第三方美术资源
- 插件启停开关、能力标签、错误隔离提示；下载任务可取消 / 重试 / 移除 / 浏览器另存

---

## 三、目录结构

```
cadence-player/
├── index.html                  # 入口 HTML
├── vite.config.ts              # 固定 1420 端口，忽略 src-tauri 热更新
├── src/
│   ├── main.tsx / App.tsx      # 入口、三段式布局、引擎事件桥接、快捷键、插件恢复、媒体会话桥接
│   ├── types/index.ts          # Track / SourcePlugin / DownloadTask / QueueItem / EqState …
│   ├── platform/               # ★ 双运行模式适配层
│   │   ├── environment.ts      #   是否 Tauri（唯一判断点）
│   │   ├── browser.ts          #   webkitdirectory + File API + 读文件头
│   │   ├── tauri.ts            #   plugin-dialog + invoke（含下载写盘、读文件头）
│   │   └── mediaCache.ts       #   Blob URL 缓存与释放；在线直链直通
│   ├── plugins/                # ★ Phase 2 插件运行时
│   │   ├── registry.ts         #   ESM 求值 / 导出校验 / 持久化 / 启停 / 恢复
│   │   ├── call.ts             #   8s 超时 / 并发限制 / 错误隔离 / 结果归一化
│   │   └── util.ts             #   超时、归一化、去重
│   ├── audio/                  # ★ 音频层
│   │   ├── engine.ts           #   HTMLAudioElement + 10 段 EQ 链 + AnalyserNode（单例）
│   │   └── eq.ts               #   频段 / 预设 / RBJ 频响曲线计算
│   ├── store/usePlayerStore.ts # 全局状态：播放 / 队列 / EQ / 插件 / 搜索 / 榜单 / 下载
│   ├── lib/                    # 文件名解析、封面配色、LRC、持久化、下载字节流、
│   │   │                      #   id3.ts（ID3v2 APIC 封面 + TIT2/TPE1/TALB 文本帧解析 + 缓存）、
│   │   │                      #   backup.ts（备份构建 / 解析 / Blob 下载 / 文件选择）、
│   │   │                      #   mediaSession.ts（系统媒体控制中心 + 全局媒体键）、常量
│   ├── components/             # 侧栏 / 顶栏 / 播放条 / 黑胶 / 频谱 / 列表 /
│   │   │                      #   QueueDrawer / EQPanel / OnlineSongList /
│   │   │                      #   FavoriteButton / AddToPlaylistButton / SongRefList / ImportDialog …
│   ├── views/                  # 首页 / 曲库 / 我喜欢的 / 歌单 / 正在播放 / 搜索 / 榜单 / 下载 / 音源
│   └── styles/                 # theme / layout / components / phase2 / phase4 / phase6 / phase7
├── src-tauri/
│   ├── src/commands.rs         # ★ 递归扫描、二进制读文件、读文件头、读同名 .lrc、下载写盘
│   ├── src/lib.rs / main.rs    # Tauri Builder 与 command 注册
│   ├── tauri.conf.json         # 窗口、asset 协议兜底、CSP null（允许 blob: ESM）
│   ├── capabilities/           # core:default + dialog:default
│   └── icons/                  # 自行生成的几何波形图标
├── public/
│   ├── demo-plugins/cadence-demo.js  # 可导入的示例插件（本地 mock）
│   └── demo-audio/01~03.wav         # 示例插件的同源媒体，仅用于演示
├── docs/PLUGIN_SPEC.md         # ★ 音源插件机制规范（含实现清单）
├── sample-music/               # 4 首示例音频（含 1 个带 ID3 封面的 MP3）+ 1 个 LRC，可随时删除
└── preview/                    # 界面截图
```

---

## 四、几个关键设计决策

**1. 为什么桌面端也把音频读成 Blob URL，而不是直接 `asset://`？**
`Web Audio API` 的 `createMediaElementSource` 对跨源媒体会输出静音，频谱就不动了。把文件字节通过 `tauri::ipc::Response` 传回前端再转成 `blob:` URL，能保证与页面同源，频谱 100% 可用。Rust 侧用 `Response` 而非 `Vec<u8>`，避免大文件被序列化成几十 MB 的 JSON 数组。`asset:` 协议仍配置为兜底通道。在线跨域直链无法保证频谱数据，已自动降级为节奏化动态波形。

**2. 插件是怎么加载的？**
读入 `.js` 文本 → `blob:` URL + 原生 ESM `import()` 求值（不用 `eval`）→ 校验 `meta` / `search` / `getMediaSource` → 注册。**导入阶段不执行任何插件函数**，不会「导入即联网」。源码存 localStorage，重启自动恢复。调用统一走 `callPlugin` 风格封装：8 秒超时、全局 4 / 单插件 2 并发、单插件失败只让该来源为空、结果归一化去重。详见 [docs/PLUGIN_SPEC.md](docs/PLUGIN_SPEC.md)。

**3. 下载闭环怎么跑？**
前端 `fetch` 逐块读取（真实字节进度、可取消），浏览器模式生成 `File` 登记进内存曲库并提供「另存」；Tauri 模式把字节以 base64 交给 Rust `write_binary_file` 写入用户选的目录，再复用同一套 `Track` 模型入库。这样不必引入 Rust HTTP 客户端，进度与超时逻辑两种模式完全一致。

**4. 歌词优先级（硬性）**
本地同名 `.lrc` → 插件 `getLyrics()`（8 秒超时）→ 暂无。第二步任何失败都静默落到「暂无」，绝不把界面卡在「读取中」。

**5. 图标与美术资源**
全部使用开源图标库 `lucide-react`；黑胶、封面、光效均为 CSS/Canvas 绘制，没有复制任何音乐平台的专有资源。ID3 内嵌封面来自用户自己的文件，同样不涉及第三方素材。

**6. 队列与播放模式怎么协同？**
`next()` 的顺序是：单曲循环（仅自然播完时）→ **显式队列队首出队** → 曲库顺序 / 随机。手动点「下一首」不会卡在单曲循环。队列项允许是尚未入库的在线歌曲，播放时才由 `playOnline()` 解析直链并入曲库；已切换过的曲目统一以 `trackId` 记入「最近播放」。队列与历史是内存态（切歌体验），不写 localStorage；EQ 与主题等偏好才持久化。

**7. 均衡器为什么既有真实滤波链又有数学曲线？**
音频图是 `MediaElementSource → 10 个 BiquadFilterNode → AnalyserNode → destination`，频谱因此反映 EQ **之后**的实际输出。面板里的频响曲线用 RBJ Audio EQ Cookbook 纯数学计算（`audio/eq.ts`），这样在还没播放、音频图尚未建立时也能画出预设形状；真实节点的 `getFrequencyResponse()` 另提供调试接口，实测「低音增强」下 60Hz 为 +9.1dB、10kHz 为 0dB。旁路时把所有 `gain` 平滑归零，不改用户的增益数组，随时可恢复。

**8. ID3 封面为什么只读文件头？**
`readFileHead` 只读前 512KB（Rust 侧上限 4MB），浏览器模式走 `File.slice()`，Tauri 模式走新增的 `read_file_head` 命令，避免为一首 FLAC 把几十 MB 读进内存。解析结果以 Blob URL 缓存在 `lib/id3.ts`，同一曲目只解析一次；取不到封面时静默回落到生成式渐变。

**9. ID3 元数据回填与封面解析怎么协同？**
两者共用 `walkFrames()` 这一套 ID3 帧遍历（边界、扩展头、unsynchronisation、压缩过滤只写一份），但分属两条独立异步链路：封面走 `getEmbeddedCover()` 生成 Blob URL 供 `<img>` 用，元数据走 `getEmbeddedMeta()` 返回文本字段。扫描时先同步建好曲库让用户立刻看到列表，再由 `enrichMetadata()` 异步逐首回填并 `set()` 局部更新，只覆盖解析到的字段（例如只有专辑没有标题时保留文件名推断的标题）；用递增序号做竞态保护，重新扫描/清空曲库后旧的回填结果自动作废。文本解码支持 ISO-8859-1、UTF-8、UTF-16（带 BOM 或无 BOM），v2.2 用 TT2/TP1/TAL 帧 id。

**10. 自定义 EQ 预设与队列拖拽怎么落地的？**
自定义预设复用 `normalizeGains()` 做脏数据规整，存 `cadence.customEqPresets`（最多 50 个），`eq.preset` 允许是 `custom:` 前缀的动态 id；删除当前生效预设时只把标记回落到「自定义」但保留曲线。队列拖拽用原生 HTML5 drag/drop，底层调用 `moveQueueItemTo(from,to)` 做数组搬移；保留上移/下移按钮作键盘与无障碍替代，拖拽全程不打断播放。

**11. 收藏与歌单为什么存「引用」而不是整首歌？**
曲库本身是内存态（本地文件句柄 `File`、Blob URL 都不可序列化），因此收藏与歌单只存一个 `SongRef`：id + 展示元数据 + （在线曲目才有的）完整 `OnlineSong`。持久化到 `cadence.favorites` / `cadence.playlists`，读取时逐字段规整并按 id 去重。播放时按 kind 分流——在线项交给 `playOnline()` 重新向插件解析直链（避免临时链接过期），本地项仅当它仍在当前曲库时 `playTrack()`，否则给出「请重新扫描」提示。移除收藏走 `removeFavorite(id)` 而非反查曲库，所以刷新后未重新扫描也能移除。整单播放把队首立即播放、其余按当前曲库可得性转成队列项。

**12. 备份导入导出怎么保证安全、又能跨设备？**
备份是带 `app/format/version` 的版本化 JSON（`lib/backup.ts`），只含可序列化的 `SongRef` / `Playlist` / `CustomEqPreset`，不含文件句柄。导出用 Blob + `<a download>`，导入用 `<input type=file>` / 拖放，纯 Web API 在浏览器与 Tauri webview 都能用，无需新增 Rust 命令。解析时先校验来源与版本，再复用 `persist.ts` 的 `normalize*` 做字段规整与去重——脏字段被丢弃而不是污染状态。导入分两种：**合并**按 id 去重、冲突项以备份为准、保留本地独有项；**覆盖**整体替换。覆盖后若当前生效的自定义 EQ 预设已不存在，标记回落到「自定义」但保留正在响的曲线。在线歌曲的 `OnlineSong` 完整存进备份，换设备导入后重新向插件解析直链即可播放（插件需自行安装）。

**13. 系统媒体键是怎么接进来的，为什么不直接改 store？**
`lib/mediaSession.ts` 是一个纯能力模块：检测 `navigator.mediaSession`，不存在就全程 no-op（老浏览器 / webview 自动降级）。Action handler（play/pause/stop/上一首/下一首/seekto/seekbackward/seekforward）只注册一次，回调由 App 的桥接层注入、转调 store 的 `toggle/next/prev/seek`，因此模块不反向依赖 store。元数据 / 播放状态 / 进度分别在「当前曲目 id 变化」「引擎 time/duration 事件」时推送，进度做秒级节流避免高频调用；封面优先在线外链，本地用 canvas 画生成式渐变 data URL（缓存），MP3 内嵌封面解析完成后异步覆盖。清空曲库会一并清空媒体会话。系统控制中心界面由操作系统渲染，应用只负责推送状态，不绘制任何 UI。系统托盘是桌面端专属能力，留待后续阶段。

---

## 五、阶段规划

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| **Phase 1** | 项目骨架、深/浅主题、Apple Music 风格排版、黑胶旋转 + Canvas 频谱、文件夹扫描、双击播放、完整播放条、本地 `.lrc`、全部页面骨架、插件规范文档 | ✅ 已交付 |
| **Phase 2/3** | 音源管理页（URL / 本地 `.js` 导入）、插件加载与超时封装、全局「全网结果」合并、3 个榜单真实 TOP 20、下载任务队列（加入 → 进度 → 完成入曲库）、在线歌词兜底 | ✅ 已交付 |
| **Phase 4** | 播放队列 / 稍后播放 / 最近播放、队列抽屉排序与出队、10 段 Web Audio 均衡器（7 预设 + 旁路 + 频响曲线 + 持久化）、MP3 ID3v2 内嵌封面 | ✅ 已交付 |
| **Phase 5** | ID3 内嵌文本元数据回填（标题/艺术家/专辑）、均衡器自定义预设保存/应用/删除（持久化）、播放队列 HTML5 拖拽排序 | ✅ 已交付 |
| **Phase 6** | 收藏（我喜欢的）、自建歌单（创建/重命名/删除/加歌/移除/整单播放）、收藏与歌单持久化、曲库/在线页收藏与加歌入口、`F` 快捷键 | ✅ 已交付 |
| **Phase 7** | 版本化 JSON 备份（收藏 + 歌单 + 自定义 EQ 预设）、导入前内容预览、合并 / 覆盖两种策略、单歌单导出、脏数据与格式错误校验、纯 Web API 双模式文件读写 | ✅ 已交付 |
| **Phase 8** | Media Session 系统媒体集成：锁屏 / 通知栏显示曲名 / 艺术家 / 专辑 / 封面、全局媒体键（播放 / 暂停 / 切歌 / 绝对与相对跳转）、播放状态与进度同步、生成式 / 内嵌封面、不支持时静默降级 | ✅ 本次交付 |
| 后续可选 | 系统托盘（桌面端专属）、元数据手动编辑并回填文件、FLAC/M4A 封面解析 | 规划中 |

---

## 六、常见问题

**Q：点了播放没声音 / 频谱不动？**
浏览器有自动播放限制，第一次播放必须由点击触发（双击/播放按钮都是用户手势）。若频谱是平缓起伏的呼吸波形，说明该媒体没有可分析的音频数据（跨域在线直链或输出设备静音），播放本身不受影响。

**Q：导入插件后搜索还是没有全网结果？**
检查「音源管理」里插件是否为启用状态、`status` 是否为 ok。插件求值失败会在卡片上显示具体错误（如缺少必需导出）。也可点搜索页「重新搜索」，8 秒后会给出失败来源提示。

**Q：下载失败 / 进度不动？**
示例插件用同源 WAV，一定能跑通。真实插件的直链若不允许跨域 `fetch`（CORS），浏览器模式会失败并给出明确错误；Tauri 模式可配合 `@tauri-apps/plugin-http` 绕过，或由插件返回同源/带 CORS 头的地址。

**Q：Tauri 下选了文件夹但列表为空？**
确认扩展名在 `AUDIO_EXTS` 白名单内（`src-tauri/src/commands.rs`）；扫描默认递归、最多 8 层 / 5000 个文件，会跳过隐藏目录。

**Q：Linux 打包报错缺依赖？**
`tauri:dev` 只需要上面列的 4 个 dev 包；`tauri:build` 生成 deb/rpm/AppImage 时可能还需要 `rpm`、`linuxdeploy` 等，可先只跑 `tauri:dev`，或在 `tauri.conf.json` 里把 `bundle.targets` 收窄成当前平台需要的格式。

**Q：为什么有些 MP3 没显示内嵌封面 / 元数据没回填？**
封面只解析 ID3v2 的 `APIC`/`PIC` 图片帧，元数据只解析 `TIT2`/`TPE1`/`TALB`（v2.2 为 `TT2`/`TP1`/`TAL`），且都只读前 512KB；标签在文件尾部（ID3v1）、超过 512KB 或用了别的帧（如 TPE2 专辑艺术家）时会回落到文件名推断值或生成式封面。FLAC/M4A 的 Vorbis comment / MP4 `covr`/`©nam` 暂不解析。

**Q：队列和「最近播放」刷新后还在吗？**
不在，这两个是内存态（曲库本身也是内存态，刷新需重新选文件夹）。持久化的是主题、音量、播放模式、EQ 设置（含自定义预设）、插件列表、下载目录等偏好。

**Q：自定义 EQ 预设存哪里、能存几个？**
存在 localStorage 的 `cadence.customEqPresets`，最多 50 个，每个含名称、10 段增益和创建时间。刷新、重启都保留；和内置预设一样一键应用，删除当前生效预设不会改变正在响的曲线。

**Q：收藏和歌单刷新后还在吗？点了播放却提示「不在当前曲库」？**
收藏（`cadence.favorites`）与歌单（`cadence.playlists`）都会持久化，刷新/重启后仍在并能直接移除、重命名。但曲库是内存态，刷新后需重新选一次文件夹；在此之前收藏里的**本地**歌曲无法出声（会给出提示），重新扫描后即可播放。**在线**收藏不受影响——它会重新调用插件解析直链（插件需处于启用状态）。

**Q：能在歌单里直接添加歌曲吗？**
歌单详情页只提供移除与整单播放；添加歌曲在曲库或全网搜索结果里完成——点每行右侧的「加入歌单」图标，选择已有歌单或就地新建。这样设计是为了让同一首歌能从任意来源（本地/在线）汇入多个歌单。

**Q：怎么备份歌单 / 换电脑迁移？**
歌单页（或「我喜欢的」页）点「导入 / 导出」→「下载备份文件」，得到一个 `cadence-playlists-时间戳.json`，包含收藏、所有歌单和自定义 EQ 预设。换设备后打开同一对话框，选文件、看预览统计、选「合并」（保留现有、按 id 去重）或「覆盖」（完全替换）即可。歌单详情页的「导出」可只导出单个歌单。**音频文件本身不在备份里**——本地歌曲仍需在目标设备重新扫描，在线歌曲需重新安装对应插件。

**Q：导入了一个错误的 / 别的软件的 JSON 会怎样？**
不会破坏现有数据。解析会先校验文件来源与版本，非 Cadence 备份、版本不兼容、坏 JSON 都会给出明确提示且不会导入；字段缺失或格式异常的条目会被丢弃或规整。确认导入前可以看到内容预览统计，确认后才真正写入。

**Q：能不能直接打开某个在线音乐平台？**
不能，也不打算这么做。本应用不内置、不破解任何平台的付费 VIP 接口；插件指向哪些音源由使用者自行决定并确保有合法访问权。

**Q：媒体键 / 锁屏控制没反应？**
先确认应用正在播放。系统媒体控制中心由操作系统提供：桌面浏览器通常在标签页或系统通知区域显示，手机 / Mac 在锁屏与控制中心显示；键盘媒体键（播放/暂停、上一首、下一首）需要处于前台或被系统识别为当前媒体源。不支持 Media Session 的浏览器会自动降级——应用照常播放，只是没有系统级控制，不会报错。Tauri 桌面端同 webview 能力，个别 Linux webview 可能不实现全部 action。

---

## 七、约束与边界

- 定位为**个人自用**工具，非分发型产品，不含任何平台专有素材或接口。
- 插件机制只负责**加载与调用**，`search` / `getMediaSource` 等函数指向哪里，由使用者自己负责。
- 所有插件调用统一 8 秒超时，单个插件失败不影响本地播放与其他插件。
- 本地同名 `.lrc` 永远优先于在线歌词。
- 示例插件与示例音频仅用于演示，可随时删除 `public/demo-plugins/`、`public/demo-audio/`、`sample-music/`，不影响应用本体。
