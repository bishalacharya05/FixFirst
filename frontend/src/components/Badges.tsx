import type { Category, Status } from '../api/types'
import { categoryLabel, SEVERITY_LABELS, statusInfo } from '../lib/labels'
import { CategoryIcon } from './ui'

export function StatusBadge({ status }: { status: Status }) {
  const s = statusInfo(status)
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${s.cls}`}>
      <span className="size-1.5 rounded-full" style={{ background: s.color }} aria-hidden="true" />
      {s.label}
    </span>
  )
}

export function CategoryTag({ category }: { category: Category }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
      <CategoryIcon category={category} className="size-3.5" />
      {categoryLabel(category)}
    </span>
  )
}

export function SeverityMeter({ severity }: { severity: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600" title={`Severity ${severity} of 5`}>
      <span className="flex gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={`h-2.5 w-1.5 rounded-full ${i <= severity ? 'bg-red-500' : 'bg-slate-200'}`} />
        ))}
      </span>
      {SEVERITY_LABELS[severity]}
      <span className="sr-only">severity {severity} of 5</span>
    </span>
  )
}
