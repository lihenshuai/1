/**
 * 均衡器频段、预设与频响曲线计算。
 *
 * 音频处理由 engine.ts 里的 BiquadFilterNode 链完成；这里额外提供一条
 * 纯数学的幅频响应曲线（RBJ Audio EQ Cookbook），让 EQ 面板在音频图还没
 * 建立（尚未播放）时也能画出真实的预设形状，且便于独立验证。
 */
import type { EqState } from '../types'

export interface EqBand {
  freq: number
  label: string
  type: 'lowshelf' | 'peaking' | 'highshelf'
}

/** 10 段图示均衡器：两端用搁架，中间用峰值滤波 */
export const EQ_BANDS: EqBand[] = [
  { freq: 31, label: '31', type: 'lowshelf' },
  { freq: 62, label: '62', type: 'peaking' },
  { freq: 125, label: '125', type: 'peaking' },
  { freq: 250, label: '250', type: 'peaking' },
  { freq: 500, label: '500', type: 'peaking' },
  { freq: 1000, label: '1k', type: 'peaking' },
  { freq: 2000, label: '2k', type: 'peaking' },
  { freq: 4000, label: '4k', type: 'peaking' },
  { freq: 8000, label: '8k', type: 'peaking' },
  { freq: 16000, label: '16k', type: 'highshelf' },
]

export const EQ_GAIN_MIN = -12
export const EQ_GAIN_MAX = 12
export const EQ_Q = 1.1
export const EQ_SAMPLE_RATE = 44100

export interface EqPreset {
  id: string
  name: string
  gains: number[]
}

export const EQ_PRESETS: EqPreset[] = [
  { id: 'flat', name: '平直', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'pop', name: '流行', gains: [2, 2, 1, -1, -2, 0, 2, 3, 3, 2] },
  { id: 'rock', name: '摇滚', gains: [5, 4, 2, -1, -2, 1, 3, 4, 4, 3] },
  { id: 'classical', name: '古典', gains: [3, 2, 1, 0, 0, -1, -1, 1, 2, 3] },
  { id: 'electronic', name: '电子', gains: [6, 5, 2, 0, -2, 0, 1, 3, 5, 6] },
  { id: 'vocal', name: '人声', gains: [-2, -2, 0, 2, 4, 5, 4, 2, 0, -1] },
  { id: 'bass', name: '低音增强', gains: [9, 7, 5, 3, 1, 0, 0, 0, 0, 0] },
]

export const EQ_FLAT: number[] = EQ_BANDS.map(() => 0)

export function clampGain(v: number): number {
  if (!Number.isFinite(v)) return 0
  return Math.min(EQ_GAIN_MAX, Math.max(EQ_GAIN_MIN, Math.round(v * 10) / 10))
}

/** 从任意输入（含持久化的脏数据）规整出长度正确的增益数组 */
export function normalizeGains(input: unknown, fallback: number[] = EQ_FLAT): number[] {
  const src = Array.isArray(input) ? input : []
  return EQ_BANDS.map((_, i) => clampGain(Number(src[i] ?? fallback[i] ?? 0)))
}

export function defaultEq(): EqState {
  return { enabled: false, gains: [...EQ_FLAT], preset: 'flat' }
}

/** 单段 biquad 的归一化系数 [b0, b1, b2, a1, a2]（已除以 a0） */
function coeffs(band: EqBand, gainDb: number, fs: number): [number, number, number, number, number] {
  const A = Math.pow(10, gainDb / 40)
  const w0 = (2 * Math.PI * Math.min(band.freq, fs / 2 - 1)) / fs
  const cosw = Math.cos(w0)
  const sinw = Math.sin(w0)
  const sqrtA = Math.sqrt(A)
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number

  if (band.type === 'peaking') {
    const alpha = sinw / (2 * EQ_Q)
    b0 = 1 + alpha * A
    b1 = -2 * cosw
    b2 = 1 - alpha * A
    a0 = 1 + alpha / A
    a1 = -2 * cosw
    a2 = 1 - alpha / A
  } else {
    // S = 1 的搁架滤波器，alpha 使用简化形式
    const alpha = (sinw / 2) * Math.sqrt((A + 1 / A) * (1 / 1 - 1) + 2)
    if (band.type === 'lowshelf') {
      b0 = A * ((A + 1) - (A - 1) * cosw + 2 * sqrtA * alpha)
      b1 = 2 * A * ((A - 1) - (A + 1) * cosw)
      b2 = A * ((A + 1) - (A - 1) * cosw - 2 * sqrtA * alpha)
      a0 = (A + 1) + (A - 1) * cosw + 2 * sqrtA * alpha
      a1 = -2 * ((A - 1) + (A + 1) * cosw)
      a2 = (A + 1) + (A - 1) * cosw - 2 * sqrtA * alpha
    } else {
      b0 = A * ((A + 1) + (A - 1) * cosw + 2 * sqrtA * alpha)
      b1 = -2 * A * ((A - 1) + (A + 1) * cosw)
      b2 = A * ((A + 1) + (A - 1) * cosw - 2 * sqrtA * alpha)
      a0 = (A + 1) - (A - 1) * cosw + 2 * sqrtA * alpha
      a1 = 2 * ((A - 1) - (A + 1) * cosw)
      a2 = (A + 1) - (A - 1) * cosw - 2 * sqrtA * alpha
    }
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0]
}

/**
 * 计算整条 EQ 链在给定频率点上的增益（dB）。
 * freqs 为 Hz 数组，返回等长 Float32Array（dB）。
 */
export function computeEqResponse(
  gains: number[],
  freqs: Float32Array,
  enabled = true,
  fs = EQ_SAMPLE_RATE,
): Float32Array {
  const out = new Float32Array(freqs.length)
  if (!enabled) return out // 全 0 dB = 旁路
  const chains = EQ_BANDS.map((band, i) => coeffs(band, clampGain(gains[i] ?? 0), fs))
  for (let k = 0; k < freqs.length; k += 1) {
    const w = (2 * Math.PI * Math.min(freqs[k], fs / 2 - 1)) / fs
    const c1 = Math.cos(w), s1 = Math.sin(w)
    const c2 = Math.cos(2 * w), s2 = Math.sin(2 * w)
    let mag = 1
    for (const [b0, b1, b2, a1, a2] of chains) {
      const nr = b0 + b1 * c1 + b2 * c2
      const ni = -(b1 * s1 + b2 * s2)
      const dr = 1 + a1 * c1 + a2 * c2
      const di = -(a1 * s1 + a2 * s2)
      const den = dr * dr + di * di
      if (den > 1e-12) mag *= Math.sqrt((nr * nr + ni * ni) / den)
    }
    out[k] = 20 * Math.log10(Math.max(mag, 1e-6))
  }
  return out
}

/** 生成对数分布的频率采样点（20Hz ~ 20kHz） */
export function logFreqs(count: number, fs = EQ_SAMPLE_RATE): Float32Array {
  const out = new Float32Array(count)
  const lo = Math.log10(20)
  const hi = Math.log10(Math.min(20000, fs / 2 - 1))
  for (let i = 0; i < count; i += 1) out[i] = Math.pow(10, lo + ((hi - lo) * i) / (count - 1))
  return out
}
