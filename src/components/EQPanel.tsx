import { useEffect, useRef, useState } from 'react'
import { Activity, BookmarkPlus, Check, Power, RotateCcw, Save, SlidersHorizontal, Trash2, X } from 'lucide-react'
import {
  computeEqResponse,
  EQ_BANDS,
  EQ_GAIN_MAX,
  EQ_GAIN_MIN,
  EQ_PRESETS,
  logFreqs,
} from '../audio/eq'
import { usePlayerStore } from '../store/usePlayerStore'
import type { CSSProperties } from 'react'

function faderStyle(v: number): CSSProperties {
  const pct = ((v - EQ_GAIN_MIN) / (EQ_GAIN_MAX - EQ_GAIN_MIN)) * 100
  return { '--range-fill': `${pct}%` } as unknown as CSSProperties
}

/** 用纯数学 RBJ 曲线画出整条 EQ 链的幅频响应（对数频率轴） */
function EqCurve({ gains, enabled, theme }: { gains: number[]; enabled: boolean; theme: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const c = ref.current
    if (!c) return
    const w = c.clientWidth
    const h = c.clientHeight
    if (!w || !h) return
    const dpr = window.devicePixelRatio || 1
    c.width = Math.round(w * dpr)
    c.height = Math.round(h * dpr)
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)

    const css = getComputedStyle(document.documentElement)
    const grid = css.getPropertyValue('--border-2').trim() || 'rgba(255,255,255,.15)'
    const faint = css.getPropertyValue('--border').trim() || 'rgba(255,255,255,.08)'
    const dim = css.getPropertyValue('--text-2').trim() || '#888'
    const a = css.getPropertyValue('--spectrum-a').trim() || '#fb7185'
    const b = css.getPropertyValue('--spectrum-b').trim() || '#a78bfa'

    const span = EQ_GAIN_MAX + 2
    const yOf = (db: number) => h / 2 - (db / span) * (h / 2 - 10)
    const xOfLog = (f: number) =>
      (Math.log10(Math.max(20, f)) - Math.log10(20)) /
      (Math.log10(20000) - Math.log10(20))

    // 水平 dB 网格
    ctx.lineWidth = 1
    for (const db of [-12, -6, 0, 6, 12]) {
      const y = yOf(db)
      ctx.strokeStyle = db === 0 ? grid : faint
      ctx.setLineDash(db === 0 ? [4, 4] : [])
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
    ctx.setLineDash([])
    // 频率竖线
    for (const f of [100, 1000, 10000]) {
      const x = xOfLog(f) * w
      ctx.strokeStyle = faint
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    ctx.fillStyle = dim
    ctx.font = '9px ui-monospace, monospace'
    ctx.fillText('+12', 4, yOf(12) - 3)
    ctx.fillText('0 dB', 4, yOf(0) - 3)
    ctx.fillText('-12', 4, yOf(-12) + 10)
    ctx.fillText('100', xOfLog(100) * w + 3, h - 4)
    ctx.fillText('1k', xOfLog(1000) * w + 3, h - 4)
    ctx.fillText('10k', xOfLog(10000) * w + 3, h - 4)

    const freqs = logFreqs(200)
    const db = computeEqResponse(gains, freqs, enabled)
    const px = (i: number) => xOfLog(freqs[i]) * w
    const py = (i: number) => yOf(Math.max(-span, Math.min(span, db[i])))

    // 曲线下方渐变填充
    const grad = ctx.createLinearGradient(0, 0, w, 0)
    grad.addColorStop(0, a)
    grad.addColorStop(1, b)
    const fill = ctx.createLinearGradient(0, 0, 0, h)
    fill.addColorStop(0, enabled ? 'rgba(251,113,133,0.22)' : 'rgba(160,160,180,0.10)')
    fill.addColorStop(1, 'rgba(129,140,248,0.02)')
    ctx.beginPath()
    ctx.moveTo(0, h / 2)
    for (let i = 0; i < freqs.length; i += 1) ctx.lineTo(px(i), py(i))
    ctx.lineTo(w, h / 2)
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()

    ctx.beginPath()
    for (let i = 0; i < freqs.length; i += 1) {
      if (i === 0) ctx.moveTo(px(i), py(i))
      else ctx.lineTo(px(i), py(i))
    }
    ctx.strokeStyle = grad
    ctx.lineWidth = 2.6
    ctx.lineJoin = 'round'
    ctx.stroke()

    // 各段中心点
    for (const band of EQ_BANDS) {
      const x = xOfLog(band.freq) * w
      ctx.beginPath()
      ctx.arc(x, yOf(0), 1.6, 0, Math.PI * 2)
      ctx.fillStyle = dim
      ctx.fill()
    }
  }, [gains, enabled, theme])

  return <canvas className="eq-curve" ref={ref} />
}

export default function EQPanel() {
  const open = usePlayerStore((s) => s.eqOpen)
  const eq = usePlayerStore((s) => s.eq)
  const theme = usePlayerStore((s) => s.theme)
  const closePanels = usePlayerStore((s) => s.closePanels)
  const setEqEnabled = usePlayerStore((s) => s.setEqEnabled)
  const setEqBand = usePlayerStore((s) => s.setEqBand)
  const applyEqPreset = usePlayerStore((s) => s.applyEqPreset)
  const resetEq = usePlayerStore((s) => s.resetEq)
  const customPresets = usePlayerStore((s) => s.customEqPresets)
  const saveCustomEq = usePlayerStore((s) => s.saveCustomEq)
  const applyCustomEq = usePlayerStore((s) => s.applyCustomEq)
  const deleteCustomEq = usePlayerStore((s) => s.deleteCustomEq)
  const [presetName, setPresetName] = useState('')

  if (!open) return null

  const builtIn = EQ_PRESETS.find((p) => p.id === eq.preset)
  const customActive = customPresets.find((p) => p.id === eq.preset)
  const presetNameLabel = builtIn?.name ?? customActive?.name ?? '自定义'
  const active = eq.enabled && eq.gains.some((g) => g !== 0)

  const doSave = () => {
    saveCustomEq(presetName)
    setPresetName('')
  }

  return (
    <div className="drawer-layer">
      <div className="drawer-backdrop" onClick={closePanels} />
      <aside className="drawer drawer--eq" role="dialog" aria-label="均衡器">
        <header className="drawer__head">
          <div>
            <span className="eyebrow"><SlidersHorizontal size={13} /> EQUALIZER</span>
            <h2>均衡器</h2>
          </div>
          <div className="eq-head-actions">
            <button
              className={`eq-power ${eq.enabled ? 'is-on' : ''}`}
              onClick={() => setEqEnabled(!eq.enabled)}
              title={eq.enabled ? '关闭均衡器（旁路）' : '开启均衡器'}
              aria-label="均衡器旁路开关"
            >
              <Power size={14} /> {eq.enabled ? '已开启' : '已旁路'}
            </button>
            <button className="icon-btn" onClick={closePanels} title="关闭" aria-label="关闭均衡器">
              <X size={19} />
            </button>
          </div>
        </header>

        <div className="eq-presets">
          {EQ_PRESETS.map((p) => (
            <button
              key={p.id}
              className={`eq-preset ${eq.preset === p.id && eq.enabled ? 'is-active' : ''}`}
              onClick={() => applyEqPreset(p.id)}
            >
              {p.name}
            </button>
          ))}
          <button className="eq-preset eq-preset--reset" onClick={resetEq} title="恢复平直并旁路">
            <RotateCcw size={12} /> 重置
          </button>
        </div>

        <div className="eq-curve-wrap">
          <EqCurve gains={eq.gains} enabled={eq.enabled} theme={theme} />
          <div className="eq-curve-note">
            <Activity size={12} /> {active ? `当前曲线：${presetNameLabel}` : '旁路中 · 频响平直'}
          </div>
        </div>

        <div className="eq-custom">
          <div className="eq-custom__head">
            <span className="eyebrow"><BookmarkPlus size={12} /> 我的预设</span>
          </div>
          <div className="eq-custom__save">
            <input
              className="eq-custom__input"
              type="text"
              maxLength={24}
              placeholder="给当前调音起个名字…"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') doSave()
              }}
              aria-label="自定义预设名称"
            />
            <button className="eq-custom__save-btn" onClick={doSave} title="保存当前 10 段增益为预设">
              <Save size={13} /> 保存
            </button>
          </div>
          {customPresets.length > 0 && (
            <div className="eq-custom__list">
              {customPresets.map((p) => (
                <div
                  key={p.id}
                  className={`eq-custom__item ${eq.preset === p.id && eq.enabled ? 'is-active' : ''}`}
                >
                  <button
                    className="eq-custom__apply"
                    onClick={() => applyCustomEq(p.id)}
                    title={`应用预设「${p.name}」`}
                  >
                    {eq.preset === p.id && eq.enabled ? <Check size={13} /> : <SlidersHorizontal size={13} />}
                    <span>{p.name}</span>
                  </button>
                  <button
                    className="icon-btn icon-btn--tiny eq-custom__del"
                    onClick={() => deleteCustomEq(p.id)}
                    title={`删除预设「${p.name}」`}
                    aria-label={`删除预设 ${p.name}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="eq-faders">
          {EQ_BANDS.map((band, i) => {
            const v = eq.gains[i] ?? 0
            return (
              <div className="eq-fader" key={band.freq}>
                <span className={`eq-fader__val ${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}`}>
                  {v > 0 ? `+${v}` : v}
                </span>
                <div className="eq-fader__track">
                  <input
                    className="range eq-fader__input"
                    type="range"
                    min={EQ_GAIN_MIN}
                    max={EQ_GAIN_MAX}
                    step={0.5}
                    value={v}
                    style={faderStyle(v)}
                    onChange={(e) => setEqBand(i, Number(e.target.value))}
                    onDoubleClick={() => setEqBand(i, 0)}
                    title={`${band.label} Hz · ${v > 0 ? '+' : ''}${v} dB（双击归零）`}
                    aria-label={`${band.label} Hz 增益`}
                  />
                </div>
                <span className="eq-fader__label">{band.label}</span>
              </div>
            )
          })}
        </div>

        <div className="drawer__foot drawer__foot--eq">
          <span>10 段 · 31 Hz ~ 16 kHz</span>
          <span>Web Audio · BiquadFilterNode</span>
        </div>
      </aside>
    </div>
  )
}
