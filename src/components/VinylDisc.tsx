import { coverColors } from '../lib/metadata'
import type { Track } from '../types'

interface Props {
  track?: Track | null
  playing?: boolean
  className?: string
}

/** 纯 CSS 黑胶：同心沟纹 + 中心标签（生成式封面）+ 高光 + 唱臂 */
export default function VinylDisc({ track, playing = false, className = '' }: Props) {
  const { from, to } = coverColors(track?.coverSeed ?? 'cadence')
  return (
    <div className={`vinyl-wrap ${playing ? 'is-playing' : ''} ${className}`}>
      <div className="vinyl">
        <div className="vinyl__grooves" />
        <div className="vinyl__label" style={{ background: `linear-gradient(140deg, ${from}, ${to})` }}>
          <span className="vinyl__label-ring" />
          <span className="vinyl__label-glyph">{track?.title?.trim()?.[0] ?? '♪'}</span>
          <span className="vinyl__hole" />
        </div>
        <div className="vinyl__shine" />
      </div>
      <div className="vinyl-arm" aria-hidden="true">
        <span className="vinyl-arm__pivot" />
        <span className="vinyl-arm__rod" />
        <span className="vinyl-arm__head" />
      </div>
    </div>
  )
}
