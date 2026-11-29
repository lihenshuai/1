import { useEffect, useState } from 'react'
import { getEmbeddedCover } from '../lib/id3'
import { coverColors } from '../lib/metadata'
import type { Track } from '../types'

interface Props {
  track?: Track | null
  /** 不传 track 时可直接指定封面种子与标题（在线歌曲场景） */
  seed?: string
  title?: string
  /** 插件返回的封面 URL；加载失败自动回落到生成式封面 */
  cover?: string
  size?: number
  rounded?: number
  className?: string
}

/**
 * 封面优先级：显式 cover（插件外链）→ 本地 MP3 的 ID3 内嵌封面 → 生成式渐变。
 * 不复制任何音乐平台的美术资源；内嵌封面按需解析，失败静默回落。
 */
export default function AlbumArt({
  track,
  seed,
  title,
  cover,
  size = 44,
  rounded,
  className = '',
}: Props) {
  const [embedded, setEmbedded] = useState<string | null>(null)
  const needEmbedded =
    !!track &&
    track.source === 'local' &&
    track.ext.toLowerCase() === 'mp3' &&
    !cover &&
    !track.cover

  useEffect(() => {
    if (!needEmbedded || !track) return
    let alive = true
    void getEmbeddedCover(track).then((url) => {
      if (alive) setEmbedded(url)
    })
    return () => {
      alive = false
    }
    // 同一曲目只解析一次；id3.ts 内部还有并发合并与结果缓存
  }, [track?.id, needEmbedded])

  const finalSeed = seed ?? track?.coverSeed ?? 'cadence'
  const finalTitle = title ?? track?.title ?? ''
  const { from, to } = coverColors(finalSeed)
  const glyph = finalTitle.trim()?.[0] ?? '♪'
  const url = cover ?? track?.cover ?? embedded ?? undefined

  return (
    <div
      className={`album-art ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: rounded ?? Math.max(6, size * 0.18),
        background: `linear-gradient(140deg, ${from} 0%, ${to} 100%)`,
      }}
      aria-hidden="true"
    >
      <span className="album-art__ring" />
      <span className="album-art__gloss" />
      <span className="album-art__glyph" style={{ fontSize: Math.max(11, size * 0.36) }}>
        {glyph}
      </span>
      {url && (
        <img
          key={url}
          className="album-art__img"
          src={url}
          alt=""
          loading="lazy"
          onError={(e) => {
            e.currentTarget.style.display = 'none'
          }}
        />
      )}
    </div>
  )
}
