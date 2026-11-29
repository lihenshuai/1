import { clampGain, EQ_BANDS, EQ_FLAT } from './eq'

export type EngineEvent =
  | 'time'
  | 'duration'
  | 'ended'
  | 'play'
  | 'pause'
  | 'loading'
  | 'ready'
  | 'error'

type Handler = (payload?: unknown) => void

/**
 * 单一 HTMLAudioElement + Web Audio 图。
 *
 * 音频图：MediaElementSource -> [EQ 滤波链] -> AnalyserNode -> destination
 * createMediaElementSource 对同一个 element 只能调用一次，因此整条图只建一次。
 * AnalyserNode 放在 EQ 之后，频谱反映的是均衡后的实际输出。
 * 所有媒体 URL 都是同源 Blob URL，AnalyserNode 才拿得到真实频域数据。
 */
class AudioEngine {
  readonly el: HTMLAudioElement
  private ctx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private source: MediaElementAudioSourceNode | null = null
  private filters: BiquadFilterNode[] = []
  private eqEnabled = false
  private eqGains: number[] = [...EQ_FLAT]
  private listeners = new Map<EngineEvent, Set<Handler>>()

  constructor() {
    this.el = new Audio()
    this.el.preload = 'metadata'
    // 不设置 crossOrigin：Blob URL 与页面同源，Web Audio 可正常分析

    this.el.addEventListener('timeupdate', () => this.emit('time', this.el.currentTime))
    this.el.addEventListener('durationchange', () => {
      if (Number.isFinite(this.el.duration)) this.emit('duration', this.el.duration)
    })
    this.el.addEventListener('loadedmetadata', () => this.emit('duration', this.el.duration))
    this.el.addEventListener('ended', () => this.emit('ended'))
    this.el.addEventListener('play', () => this.emit('play'))
    this.el.addEventListener('pause', () => this.emit('pause'))
    this.el.addEventListener('waiting', () => this.emit('loading'))
    this.el.addEventListener('canplay', () => this.emit('ready'))
    this.el.addEventListener('error', () => {
      const e = this.el.error
      const text = e ? `媒体加载失败 (code ${e.code})` : '媒体加载失败'
      this.emit('error', text)
    })
  }

  private async ensureGraph(): Promise<void> {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        try {
          await this.ctx.resume()
        } catch {
          /* 忽略：下次用户手势再试 */
        }
      }
      return
    }
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return

    this.ctx = new Ctor()
    this.source = this.ctx.createMediaElementSource(this.el)
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 1024
    this.analyser.smoothingTimeConstant = 0.82
    this.analyser.minDecibels = -88
    this.analyser.maxDecibels = -18

    // 建一次性的 10 段 EQ 链；旁路时把所有 gain 置 0，等价于平直响应
    this.filters = EQ_BANDS.map((band, i) => {
      const f = this.ctx!.createBiquadFilter()
      f.type = band.type
      f.frequency.value = band.freq
      if (band.type === 'peaking') f.Q.value = 1.1
      f.gain.value = this.eqEnabled ? clampGain(this.eqGains[i] ?? 0) : 0
      return f
    })

    let node: AudioNode = this.source
    for (const f of this.filters) {
      node.connect(f)
      node = f
    }
    node.connect(this.analyser)
    this.analyser.connect(this.ctx.destination)
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume()
      } catch {
        /* 忽略 */
      }
    }
  }

  load(url: string): void {
    this.el.src = url
    this.el.load()
  }

  stop(): void {
    this.el.pause()
    this.el.removeAttribute('src')
    this.el.load()
  }

  async play(): Promise<void> {
    await this.ensureGraph()
    await this.el.play()
  }

  pause(): void {
    this.el.pause()
  }

  seek(seconds: number): void {
    if (!Number.isFinite(this.el.duration)) return
    const max = Math.max(0, this.el.duration - 0.05)
    this.el.currentTime = Math.min(Math.max(0, seconds), max)
  }

  setVolume(v: number): void {
    this.el.volume = Math.min(1, Math.max(0, v))
  }

  setMuted(muted: boolean): void {
    this.el.muted = muted
  }

  /**
   * 应用均衡器增益。音频图尚未建立（还没播放过）时只记录状态，
   * ensureGraph 建链时会读取；平滑过渡避免拖动滑块时产生爆音。
   */
  setEq(enabled: boolean, gains: number[]): void {
    this.eqEnabled = enabled
    this.eqGains = gains.slice()
    if (!this.ctx || !this.filters.length) return
    const t = this.ctx.currentTime
    this.filters.forEach((f, i) => {
      const g = enabled ? clampGain(gains[i] ?? 0) : 0
      f.gain.setTargetAtTime(g, t, 0.02)
    })
  }

  /** 真实音频图上各滤波节点的增益值，供调试与验证（未建图返回空数组）。 */
  getAppliedGains(): number[] {
    return this.filters.map((f) => Math.round(f.gain.value * 10) / 10)
  }

  /** 真实音频图的组合幅频响应（dB），用于对照纯数学曲线。 */
  getEqResponse(freqs: Float32Array): Float32Array {
    const total = new Float32Array(freqs.length)
    if (!this.ctx || !this.filters.length) return total
    const f = freqs as Float32Array<ArrayBuffer>
    const mag = new Float32Array(freqs.length) as Float32Array<ArrayBuffer>
    const phase = new Float32Array(freqs.length) as Float32Array<ArrayBuffer>
    for (const filter of this.filters) {
      filter.getFrequencyResponse(f, mag, phase)
      for (let i = 0; i < total.length; i += 1) {
        total[i] += 20 * Math.log10(Math.max(mag[i], 1e-6))
      }
    }
    return total
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser
  }

  /** 频谱组件每帧调用；未建立音频图时返回 false，由组件绘制静态波形。 */
  readFrequency(target: Uint8Array): boolean {
    if (!this.analyser) return false
    this.analyser.getByteFrequencyData(target as Uint8Array<ArrayBuffer>)
    return true
  }

  on(event: EngineEvent, handler: Handler): () => void {
    let set = this.listeners.get(event)
    if (!set) {
      set = new Set()
      this.listeners.set(event, set)
    }
    set.add(handler)
    return () => set!.delete(handler)
  }

  private emit(event: EngineEvent, payload?: unknown): void {
    this.listeners.get(event)?.forEach((h) => h(payload))
  }
}

export const engine = new AudioEngine()

// 开发模式下暴露一个只读调试句柄，方便在 DevTools 里检查音频图状态；
// 生产构建中 import.meta.env.DEV 为 false，会被完全 tree-shake 掉。
if (import.meta.env.DEV) {
  ;(window as unknown as { __cadenceEngine?: AudioEngine }).__cadenceEngine = engine
}
