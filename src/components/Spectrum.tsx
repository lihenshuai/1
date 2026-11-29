import { useEffect, useRef } from 'react'
import { engine } from '../audio/engine'

interface Props {
  active?: boolean
  bars?: number
  height?: number
  theme?: string
  className?: string
}

function roundedBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.lineTo(x + w - rr, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
  ctx.lineTo(x + w, y + h)
  ctx.lineTo(x, y + h)
  ctx.lineTo(x, y + rr)
  ctx.quadraticCurveTo(x, y, x + rr, y)
  ctx.closePath()
  ctx.fill()
}

/**
 * Canvas 频谱：AnalyserNode 的频域数据按对数分桶绘制成柱状。
 * 未播放时画一条缓慢呼吸的静态波形，界面不会显得死掉。
 */
export default function Spectrum({
  active = false,
  bars = 56,
  height = 96,
  theme = 'dark',
  className = '',
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const peaks = useRef<number[]>([])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const data = new Uint8Array(512)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let w = 1
    let h = 1
    let gradient = ctx.createLinearGradient(0, 1, 0, 0)
    let raf = 0

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      w = Math.max(1, Math.floor(rect.width))
      h = Math.max(1, Math.floor(rect.height))
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const css = getComputedStyle(document.documentElement)
      const a = css.getPropertyValue('--spectrum-a').trim() || '#fb7185'
      const b = css.getPropertyValue('--spectrum-b').trim() || '#a78bfa'
      gradient = ctx.createLinearGradient(0, h, 0, 0)
      gradient.addColorStop(0, b)
      gradient.addColorStop(0.5, a)
      gradient.addColorStop(1, a)
    }

    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    resize()

    const draw = () => {
      ctx.clearRect(0, 0, w, h)

      // 三态：real = AnalyserNode 真实频域数据；
      // fallback = 正在播放但拿不到数据（在线音源跨域 / 输出设备静音），
      //            用随节奏起伏的动态波形代替一条死平线；
      // idle = 未播放时的呼吸波形。
      let mode: 'idle' | 'real' | 'fallback' = 'idle'
      if (active) {
        const ok = engine.readFrequency(data)
        if (ok) {
          let signal = false
          for (let k = 0; k < 72; k += 1) {
            if (data[k] > 3) {
              signal = true
              break
            }
          }
          mode = signal ? 'real' : 'fallback'
        } else {
          mode = 'fallback'
        }
      }
      const usable = Math.floor(data.length * 0.5)
      const gap = Math.max(2, w / bars / 4)
      const bw = Math.max(2, (w - gap * (bars - 1)) / bars)
      const now = performance.now()
      ctx.fillStyle = gradient

      for (let i = 0; i < bars; i += 1) {
        let v: number
        if (mode === 'real') {
          // 低频占更多柱，高频压缩，视觉更接近真实听感
          const t0 = Math.pow(i / bars, 1.65) * usable
          const t1 = Math.max(t0 + 1, Math.pow((i + 1) / bars, 1.65) * usable)
          let sum = 0
          let n = 0
          for (let k = Math.floor(t0); k < Math.min(Math.ceil(t1), data.length); k += 1) {
            sum += data[k]
            n += 1
          }
          v = n ? Math.pow(sum / n / 255, 0.74) : 0
        } else if (mode === 'fallback') {
          const pulse = 0.55 + 0.45 * Math.abs(Math.sin(now / 420))
          const shape = 0.35 + 0.65 * Math.pow(Math.sin((i / bars) * Math.PI), 0.8)
          const wobble = 0.65 + 0.35 * Math.sin(i * 0.5 + now / 260)
          v = 0.06 + 0.42 * pulse * shape * wobble
        } else {
          v =
            0.055 +
            0.035 * Math.sin(i * 0.33 + now / 1100) +
            0.022 * Math.sin(i * 0.87 + now / 1600)
        }
        const target = Math.max(0.025, Math.min(1, v))
        const prev = peaks.current[i] ?? 0
        peaks.current[i] = Math.max(target, prev - 0.014)
        const bh = Math.max(3, peaks.current[i] * (h - 10))
        const x = i * (bw + gap)
        const y = h - bh
        roundedBar(ctx, x, y, bw, bh, Math.min(bw / 2, 3))
        if (peaks.current[i] > 0.09) {
          ctx.globalAlpha = 0.5
          ctx.fillRect(x, Math.max(0, y - 4), bw, 2)
          ctx.globalAlpha = 1
        }
      }
      raf = requestAnimationFrame(draw)
    }
    draw()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [active, bars, theme])

  return <canvas ref={canvasRef} className={`spectrum ${className}`} style={{ height }} />
}
