import type { Category, Status } from '../api/types'
import { categoryEmoji, categoryLabel, SEVERITY_LABELS, statusInfo } from '../lib/labels'

export function StatusBadge({ status }: { status: Status }) {
  const s = statusInfo(status)
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span>
}

export function CategoryTag({ category }: { category: Category }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
      <span aria-hidden="true">{categoryEmoji(category)}</span>
      {categoryLabel(category)}
    </span>
  )
}

export function SeverityMeter({ severity }: { severity: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600" title={`Severity ${severity} of 5`}>
      <span className="flex gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={`h-2.5 w-1.5 rounded-sm ${i <= severity ? 'bg-red-500' : 'bg-slate-200'}`} />
        ))}
      </span>
      {SEVERITY_LABELS[severity]}
      <span className="sr-only">severity {severity} of 5</span>
    </span>
  )
}
