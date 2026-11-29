import type { ChartInfo } from '../types'

/** 榜单入口定义。数据由 Phase 2 的插件 getChart() 提供，这里只定义 UI 元数据。 */
export const CHARTS: ChartInfo[] = [
  {
    id: 'hot',
    name: '热歌榜',
    subtitle: '正在被反复播放的歌',
    icon: 'flame',
    gradient: 'linear-gradient(135deg, #fb7185 0%, #f97316 100%)',
  },
  {
    id: 'new',
    name: '新歌榜',
    subtitle: '刚刚上架的新鲜声音',
    icon: 'sparkles',
    gradient: 'linear-gradient(135deg, #a78bfa 0%, #6366f1 100%)',
  },
  {
    id: 'soaring',
    name: '飙升榜',
    subtitle: '热度上升最快的歌',
    icon: 'trending',
    gradient: 'linear-gradient(135deg, #34d399 0%, #0ea5e9 100%)',
  },
]

export const PLAY_MODE_LABEL: Record<string, string> = {
  sequence: '列表循环',
  'repeat-one': '单曲循环',
  shuffle: '随机播放',
}
