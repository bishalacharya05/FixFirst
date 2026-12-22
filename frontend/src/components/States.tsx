import { AlertCircle, Inbox, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { FeaturedIcon } from './ui'

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-16 text-slate-500">
      <span className="size-5 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
      <span className="text-sm">{label}</span>
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-2xl bg-red-50 p-4 text-sm text-red-800">
      <AlertCircle className="mt-0.5 size-5 shrink-0 text-red-500" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p>{message}</p>
        {onRetry && (
          <button onClick={onRetry} className="btn-secondary btn-sm mt-3">
            Try again
          </button>
        )}
      </div>
    </div>
  )
}

export function EmptyState({
  title,
  children,
  icon = Inbox,
  action,
}: {
  title: string
  children?: ReactNode
  icon?: LucideIcon
  action?: ReactNode
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <FeaturedIcon icon={icon} size="lg" />
      <p className="mt-4 text-lg font-semibold tracking-tight text-slate-900">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-slate-500">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

/** Soft notice banner (success / info / warning). */
export function Notice({
  tone = 'info',
  icon: Icon,
  children,
}: {
  tone?: 'success' | 'info' | 'warning' | 'ai'
  icon?: LucideIcon
  children: ReactNode
}) {
  const cls = {
    success: 'bg-emerald-50 text-emerald-900',
    info: 'bg-brand-50 text-brand-900',
    warning: 'bg-amber-50 text-amber-900',
    ai: 'bg-violet-50 text-violet-900',
  }[tone]
  return (
    <div role="status" className={`flex items-start gap-3 rounded-2xl p-4 text-sm ${cls}`}>
      {Icon && <Icon className="mt-0.5 size-5 shrink-0 opacity-80" aria-hidden="true" />}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
