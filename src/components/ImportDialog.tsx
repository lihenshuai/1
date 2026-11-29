import { useRef, useState } from 'react'
import { AlertCircle, Check, FileJson, FolderUp, Heart, ListMusic, Music2, SlidersHorizontal, X } from 'lucide-react'
import { downloadBackup, parseBackup } from '../lib/backup'
import { usePlayerStore } from '../store/usePlayerStore'
import type { BackupPreview, ImportMode } from '../types'

/** 歌单导入对话框：选文件 → 预览 → 选合并/覆盖 → 确认。 */
export default function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const importBackup = usePlayerStore((s) => s.importBackup)
  const exportBackup = usePlayerStore((s) => s.exportBackup)
  const [preview, setPreview] = useState<BackupPreview | null>(null)
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<ImportMode>('merge')
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  if (!open) return null

  const reset = () => {
    setPreview(null)
    setFileName('')
    setError('')
    setMode('merge')
  }
  const close = () => {
    reset()
    onClose()
  }

  const consumeText = (text: string, name: string) => {
    setError('')
    const result = parseBackup(text)
    if (!result.ok) {
      setPreview(null)
      setFileName('')
      setError(result.error)
      return
    }
    setPreview(result.preview)
    setFileName(name)
  }

  const onInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      consumeText(await file.text(), file.name)
    } catch {
      setError('无法读取该文件')
    } finally {
      e.target.value = ''
    }
  }

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    try {
      consumeText(await file.text(), file.name)
    } catch {
      setError('无法读取该文件')
    }
  }

  const doImport = () => {
    if (!preview) return
    setBusy(true)
    try {
      importBackup(preview.payload, mode)
      close()
    } finally {
      setBusy(false)
    }
  }

  const doExport = () => {
    downloadBackup(exportBackup())
  }

  return (
    <div className="modal-layer" role="dialog" aria-modal="true" aria-label="导入导出歌单">
      <div className="modal-backdrop" onClick={close} />
      <div className="modal-card importer">
        <div className="importer__head">
          <div>
            <span className="eyebrow"><FolderUp size={13} /> DATA PORTABILITY</span>
            <h2>导入 / 导出歌单</h2>
            <p>把收藏与歌单打包成 JSON 文件，方便备份或换设备迁移。</p>
          </div>
          <button className="icon-btn" onClick={close} aria-label="关闭"><X size={18} /></button>
        </div>

        <div className="importer__body">
          {/* 导分区 */}
          <section className="imp-section">
            <h3><FileJson size={15} /> 导出全部数据</h3>
            <p className="imp-section__hint">包含「我喜欢的」、所有自建歌单和自定义均衡器预设，不含音频文件本身。</p>
            <button className="btn btn--primary btn--sm" onClick={doExport}>
              <FileJson size={15} /> 下载备份文件
            </button>
          </section>

          <div className="imp-divider" />

          {/* 导入区 */}
          <section className="imp-section">
            <h3><FolderUp size={15} /> 从备份文件导入</h3>

            <div
              className={`imp-drop ${dragging ? 'is-dragging' : ''} ${preview ? 'has-file' : ''}`}
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
            >
              <input ref={inputRef} type="file" accept=".json,application/json" onChange={onInputChange} hidden />
              {preview ? (
                <>
                  <Check size={22} className="imp-drop__ok" />
                  <strong>{fileName}</strong>
                  <span>点击或拖入其他文件可替换</span>
                </>
              ) : (
                <>
                  <FolderUp size={22} />
                  <strong>点击选择备份文件，或拖到这里</strong>
                  <span>支持 Cadence 导出的 .json 备份</span>
                </>
              )}
            </div>

            {error && (
              <div className="imp-error"><AlertCircle size={15} /> {error}</div>
            )}

            {preview && (
              <>
                <div className="imp-preview">
                  <div className="imp-preview__title">文件内容预览</div>
                  <div className="imp-stats">
                    <span><Heart size={13} /> {preview.favorites} 收藏</span>
                    <span><ListMusic size={13} /> {preview.playlists} 歌单</span>
                    <span><Music2 size={13} /> {preview.songs} 首</span>
                    {preview.customEqPresets > 0 && (
                      <span><SlidersHorizontal size={13} /> {preview.customEqPresets} EQ 预设</span>
                    )}
                  </div>
                  {preview.playlistNames.length > 0 && (
                    <div className="imp-preview__names">
                      {preview.playlistNames.slice(0, 6).join('、')}
                      {preview.playlistNames.length > 6 ? ` 等 ${preview.playlistNames.length} 个` : ''}
                    </div>
                  )}
                  <div className="imp-preview__date">
                    导出于 {new Date(preview.exportedAt).toLocaleString('zh-CN')}
                  </div>
                </div>

                <div className="imp-modes">
                  <label className={`imp-mode ${mode === 'merge' ? 'is-active' : ''}`}>
                    <input type="radio" name="import-mode" checked={mode === 'merge'} onChange={() => setMode('merge')} />
                    <strong>合并</strong>
                    <span>保留现有数据，按 id 去重；同名项目以备份文件为准。</span>
                  </label>
                  <label className={`imp-mode ${mode === 'replace' ? 'is-active' : ''}`}>
                    <input type="radio" name="import-mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
                    <strong>覆盖</strong>
                    <span>清空现有收藏与歌单，完全恢复为备份文件的内容。</span>
                  </label>
                </div>
              </>
            )}
          </section>
        </div>

        <div className="importer__foot">
          <button className="btn btn--ghost btn--sm" onClick={close}>取消</button>
          <button className="btn btn--primary btn--sm" disabled={!preview || busy} onClick={doImport}>
            <FolderUp size={15} /> {busy ? '导入中…' : '确认导入'}
          </button>
        </div>
      </div>
    </div>
  )
}
