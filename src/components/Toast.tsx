import { useEffect } from 'react'
import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { usePlayerStore } from '../store/usePlayerStore'

const ICONS = {
  success: <CheckCircle2 size={17} />,
  info: <Info size={17} />,
  error: <XCircle size={17} />,
}

export default function Toast() {
  const notice = usePlayerStore((s) => s.notice)
  const dismiss = usePlayerStore((s) => s.dismissNotice)

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(dismiss, 3800)
    return () => window.clearTimeout(timer)
  }, [notice, dismiss])

  if (!notice) return null
  return (
    <div className={`toast toast--${notice.kind}`} key={notice.id} role="status">
      {ICONS[notice.kind]}
      <span>{notice.text}</span>
      <button className="icon-btn icon-btn--tiny" onClick={dismiss} aria-label="关闭提示">
        <X size={14} />
      </button>
    </div>
  )
}
