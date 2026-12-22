import type { LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'

const nf = new Intl.NumberFormat()

export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string
  value: ReactNode
  hint?: string
  icon?: LucideIcon
}) {
  return (
    <div className="card viz-root flex flex-col">
      {Icon && (
        <span className="mb-4 inline-flex size-10 items-center justify-center rounded-xl bg-field text-slate-600" aria-hidden="true">
          <Icon className="size-5" strokeWidth={1.75} />
        </span>
      )}
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums" style={{ color: 'var(--text-primary)' }}>{value}</p>
      {hint && <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>{hint}</p>}
    </div>
  )
}

/** Horizontal bars, one hue, figure printed on each row (meter list). */
export function BarList({
  rows,
  empty = 'No data yet',
}: {
  rows: { key: string; label: ReactNode; value: number }[]
  empty?: string
}) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  if (rows.length === 0 || rows.every((r) => r.value === 0)) {
    return <p className="py-6 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>{empty}</p>
  }
  return (
    <ul className="viz-root space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-3 text-sm" title={`${r.value}`}>
          <span className="truncate" style={{ color: 'var(--text-primary)' }}>{r.label}</span>
          <span className="h-3 overflow-hidden rounded-full" style={{ background: 'var(--track)' }} aria-hidden="true">
            {r.value > 0 && (
              <span className="block h-3 rounded-r-full" style={{ width: `${(r.value / max) * 100}%`, background: 'var(--series-1)', minWidth: 4 }} />
            )}
          </span>
          <span className="text-right tabular-nums" style={{ color: 'var(--text-primary)' }}>{nf.format(r.value)}</span>
        </li>
      ))}
    </ul>
  )
}

interface Series {
  key: string
  label: string
  color: string
}

/**
 * Grouped columns over time (e.g. reported vs fixed per week).
 * Hover/focus a week for a tooltip; "Table" shows the same numbers as a table.
 */
export function GroupedColumns({
  data,
  series,
  xLabel,
  title,
}: {
  data: Record<string, number | string>[]
  series: Series[]
  xLabel: (d: Record<string, number | string>) => string
  title: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const [asTable, setAsTable] = useState(false)

  const W = 640
  const H = 220
  const pad = { top: 12, right: 8, bottom: 28, left: 32 }
  const innerW = W - pad.left - pad.right
  const innerH = H - pad.top - pad.bottom
  const maxVal = Math.max(1, ...data.flatMap((d) => series.map((s) => Number(d[s.key]))))
  const step = maxVal <= 5 ? 1 : Math.ceil(maxVal / 4)
  const top = Math.ceil(maxVal / step) * step
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step)
  const y = (v: number) => pad.top + innerH - (v / top) * innerH
  const band = innerW / data.length
  const barW = Math.min(18, (band * 0.7 - 2 * (series.length - 1)) / series.length)
  const groupW = barW * series.length + 2 * (series.length - 1)

  return (
    <div className="viz-root space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-3" aria-label="Legend">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
              {s.label}
            </span>
          ))}
        </div>
        <button className="btn-ghost btn-sm" onClick={() => setAsTable((t) => !t)}>
          {asTable ? 'Show chart' : 'Show as table'}
        </button>
      </div>

      {asTable ? (
        <table className="w-full text-sm">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="text-left" style={{ color: 'var(--text-secondary)' }}>
              <th className="py-1 font-medium">Week of</th>
              {series.map((s) => <th key={s.key} className="py-1 text-right font-medium">{s.label}</th>)}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {data.map((d, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="py-1">{xLabel(d)}</td>
                {series.map((s) => <td key={s.key} className="py-1 text-right">{d[s.key]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={title}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)}
                  stroke={t === 0 ? 'var(--baseline)' : 'var(--grid)'} strokeWidth={1} />
                <text x={pad.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--text-secondary)"
                  style={{ fontVariantNumeric: 'tabular-nums' }}>{t}</text>
              </g>
            ))}
            {data.map((d, i) => {
              const x0 = pad.left + band * i + (band - groupW) / 2
              return (
                <g key={i}>
                  {hover === i && <rect x={pad.left + band * i} y={pad.top} width={band} height={innerH} fill="#000" opacity={0.04} />}
                  {series.map((s, j) => {
                    const v = Number(d[s.key])
                    if (v <= 0) return null
                    const h = Math.max(2, (v / top) * innerH)
                    const x = x0 + j * (barW + 2)
                    const r = Math.min(4, barW / 2, h)
                    // 4px rounded top, square on the baseline
                    const path = `M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + barW - r} Q${x + barW},${y(0) - h} ${x + barW},${y(0) - h + r} V${y(0)} Z`
                    return <path key={s.key} d={path} fill={s.color} />
                  })}
                  <text x={pad.left + band * i + band / 2} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">
                    {xLabel(d)}
                  </text>
                  {/* hit target: the whole week column */}
                  <rect x={pad.left + band * i} y={pad.top} width={band} height={innerH + pad.bottom} fill="transparent"
                    tabIndex={0} aria-label={`${xLabel(d)}: ${series.map((s) => `${s.label} ${d[s.key]}`).join(', ')}`}
                    onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
                </g>
              )
            })}
          </svg>
          {hover !== null && (
            <div className="pointer-events-none absolute top-0 rounded-xl bg-white px-3 py-2 text-xs shadow-lg ring-1 ring-slate-200"
              style={{ left: `${Math.min(75, Math.max(0, ((pad.left + band * hover + band / 2) / W) * 100 - 10))}%` }}>
              <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>Week of {xLabel(data[hover])}</p>
              {series.map((s) => (
                <p key={s.key} className="flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                  <span className="size-2 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
                  {s.label}: <strong className="tabular-nums">{data[hover][s.key]}</strong>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
