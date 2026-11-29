/**
 * Cadence 示例音源插件（仅用于本地演示与验收）
 *
 * - 完全自包含的虚构曲库，不指向、不请求任何真实音乐平台
 * - 媒体地址指向本项目 public/demo-audio/ 下的同源示例 WAV，
 *   因此播放 / 频谱 / 下载进度都能真实跑通
 * - 所有函数都模拟了一点网络延迟，便于观察 loading 状态与超时封装
 *
 * 导入方式：在「音源管理」里填 URL
 *   http://localhost:1420/demo-plugins/cadence-demo.js
 * 或点击页面上的「导入示例音源」按钮。
 */

export const meta = {
  id: 'cadence-demo',
  name: '示例音源 · Demo Tapes',
  version: '1.0.0',
  description: '本地虚构曲库，仅用于演示插件机制，不访问任何在线音乐平台',
}

// 3 个示例音频循环复用，保证同源、可播放、可 fetch
const MEDIA = ['/demo-audio/01.wav', '/demo-audio/02.wav', '/demo-audio/03.wav']

const SONGS = [
  ['晨雾来信', '林间信号', 'Demo Tapes Vol.1'],
  ['玻璃海岸', '海盐电台', 'Demo Tapes Vol.1'],
  ['夜航西行', '北纬四十', 'Demo Tapes Vol.1'],
  ['旧磁带', '慢速周日', 'Demo Tapes Vol.1'],
  ['白噪之城', '空房间乐团', 'Demo Tapes Vol.2'],
  ['雨后频率', '林间信号', 'Demo Tapes Vol.2'],
  ['纸飞机', '少年邮局', 'Demo Tapes Vol.2'],
  ['冬夜电报', '北纬四十', 'Demo Tapes Vol.2'],
  ['潮汐来信', '海盐电台', 'Demo Tapes Vol.3'],
  ['月球背面', '空房间乐团', 'Demo Tapes Vol.3'],
  ['樱花缓存', '慢速周日', 'Demo Tapes Vol.3'],
  ['未寄出的歌', '少年邮局', 'Demo Tapes Vol.3'],
  ['蓝色时差', '林间信号', 'Demo Tapes Vol.4'],
  ['街角引力', '北纬四十', 'Demo Tapes Vol.4'],
  ['木质心跳', '慢速周日', 'Demo Tapes Vol.4'],
  ['静电花园', '空房间乐团', 'Demo Tapes Vol.4'],
  ['远山回声', '海盐电台', 'Demo Tapes Vol.5'],
  ['半拍休止', '少年邮局', 'Demo Tapes Vol.5'],
  ['灯塔与鲸', '林间信号', 'Demo Tapes Vol.5'],
  ['黄昏协议', '北纬四十', 'Demo Tapes Vol.5'],
  ['云层之上', '空房间乐团', 'Demo Tapes Vol.6'],
  ['逆时针', '慢速周日', 'Demo Tapes Vol.6'],
  ['光的褶皱', '海盐电台', 'Demo Tapes Vol.6'],
  ['最后一班电车', '少年邮局', 'Demo Tapes Vol.6'],
].map(([title, artist, album], i) => ({
  id: 'demo-' + String(i + 1).padStart(2, '0'),
  title,
  artist,
  album,
  duration: 12,
  cover: '',
  _media: i % MEDIA.length,
}))

function find(id) {
  return SONGS.find((s) => s.id === id)
}

function toPublic(song) {
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    album: song.album,
    duration: song.duration,
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 全局搜索：关键词为空时返回默认推荐，否则按标题/艺术家/专辑过滤 */
export async function search(keyword) {
  await delay(180)
  const kw = String(keyword || '').trim().toLowerCase()
  if (!kw) return SONGS.slice(0, 12).map(toPublic)
  const hits = SONGS.filter((s) =>
    (s.title + ' ' + s.artist + ' ' + s.album).toLowerCase().includes(kw),
  )
  // 关键词没命中时给一批推荐，保证演示时总有结果
  return (hits.length ? hits : SONGS.slice(0, 8)).map(toPublic)
}

/** 解析可播放直链：同源地址，Web Audio 频谱与下载进度都可正常工作 */
export async function getMediaSource(song) {
  await delay(120)
  const s = find(String(song && song.id))
  if (!s) throw new Error('示例曲库里没有这首歌')
  return { url: MEDIA[s._media], mimeType: 'audio/wav' }
}

/** 在线歌词兜底：返回带时间轴的 LRC */
export async function getLyrics(song) {
  await delay(150)
  const s = find(String(song && song.id))
  const title = s ? s.title : '这首歌'
  const artist = s ? s.artist : '未知艺术家'
  const lines = [
    '[00:00.00]' + title + ' · ' + artist,
    '[00:02.00]这段歌词由示例插件在线返回',
    '[00:04.20]本地没有同名 .lrc 时才会走到这里',
    '[00:06.40]所有请求都有八秒超时保护',
    '[00:08.60]播放不会因此被卡住',
    '[00:10.80]示例音源 · 仅用于演示插件机制',
  ]
  return { lrc: lines.join('\n') }
}

/** 三个榜单各自给一份不同的排序，展示 TOP 20 */
export async function getChart(chartId) {
  await delay(200)
  let list
  if (chartId === 'new') list = [...SONGS].reverse()
  else if (chartId === 'soaring') list = [...SONGS].sort((a, b) => (b._media - a._media) || a.id.localeCompare(b.id))
  else list = [...SONGS]
  return list.slice(0, 20).map(toPublic)
}
