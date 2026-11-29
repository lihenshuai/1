import type { ReactNode } from 'react'

interface Props {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
  compact?: boolean
  className?: string
}

export default function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  className = '',
}: Props) {
  return (
    <div className={`empty-state ${compact ? 'empty-state--compact' : ''} ${className}`}>
      <div className="empty-state__icon">{icon}</div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  )
}
