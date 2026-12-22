import { Zap } from 'lucide-react'
import type { Priority } from '../../api/types'

const PARTS = [
  { key: 'severity_points', label: 'Severity', max: 50, color: 'var(--series-1)', how: 'severity × 10' },
  { key: 'support_points', label: 'Supporters', max: 30, color: 'var(--series-2)', how: '1.5 per supporter, up to 20' },
  { key: 'age_points', label: 'Days open', max: 20, color: 'var(--series-3)', how: '⅔ per day, up to 30 days' },
] as const

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

/** Small score pill for cards and lists. */
export function PriorityPill({ priority }: { priority: Priority | null }) {
  if (!priority || priority.score === 0) return null
  return (
    <span
      className="ink inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums shadow-sm"
      title={`Priority ${fmt(priority.score)} of 100: severity ${fmt(priority.severity_points)} + supporters ${fmt(priority.support_points)} + days open ${fmt(priority.age_points)}`}
    >
      <Zap className="size-3" fill="currentColor" aria-hidden="true" />
      {fmt(priority.score)}
    </span>
  )
}

/**
 * Score as a segmented bar on a 0-100 track, with each part's figures beside it
 * (figures are printed, so colour never carries the meaning alone).
 */
export function PriorityBreakdown({ priority, fixed }: { priority: Priority; fixed?: boolean }) {
  return (
    <div className="viz-root space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">Priority score</h2>
        <p>
          <span className="text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>{fmt(priority.score)}</span>
          <span className="text-sm" style={{ color: 'var(--text-secondary)' }}> / 100</span>
        </p>
      </div>
      {fixed ? (
        <p className="text-sm text-slate-600">Fixed reports score 0. They no longer compete for repair crews.</p>
      ) : (
        <>
          <div
            className="flex h-3 w-full overflow-hidden rounded-full"
            style={{ background: 'var(--track)', gap: 2 }}
            role="img"
            aria-label={`Priority ${fmt(priority.score)} of 100`}
          >
            {PARTS.map((p) => {
              const v = priority[p.key]
              return v > 0 ? (
                <div key={p.key} style={{ width: `${v}%`, background: p.color }} title={`${p.label}: ${fmt(v)} of ${p.max}`} />
              ) : null
            })}
          </div>
          <ul className="space-y-2 text-sm">
            {PARTS.map((p) => (
              <li key={p.key} className="flex items-start gap-2.5">
                <span className="mt-1.5 size-2.5 shrink-0 rounded-sm" style={{ background: p.color }} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium" style={{ color: 'var(--text-primary)' }}>{p.label}</span>
                  <span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>{p.how}</span>
                </span>
                <span className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {fmt(priority[p.key])} <span style={{ color: 'var(--text-secondary)' }}>/ {p.max}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-500">
            Open for {priority.days_open} day{priority.days_open === 1 ? '' : 's'}. Higher scores are fixed first.
          </p>
        </>
      )}
    </div>
  )
}
