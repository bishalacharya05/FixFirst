import { useState } from 'react'
import type { Category, SortBy, Status } from '../api/types'
import { activeFilterCount, type ReportFilters } from '../lib/filters'
import { CATEGORIES, SEVERITY_LABELS, STATUSES } from '../lib/labels'

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v]
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-9 rounded-full border px-3 text-sm transition ${on ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'}`}
    >
      {children}
    </button>
  )
}

export function FilterBar({
  filters,
  update,
  showSort,
}: {
  filters: ReportFilters
  update: (p: Partial<ReportFilters>) => void
  showSort: boolean
}) {
  const [open, setOpen] = useState(false)
  const count = activeFilterCount(filters)

  return (
    <div className="card space-y-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
          className="btn-secondary min-h-9 px-3 sm:hidden">
          Filters{count > 0 && ` (${count})`} {open ? '▴' : '▾'}
        </button>
        {showSort && (
          <label className="ml-auto flex items-center gap-2 text-sm text-slate-600 sm:order-last">
            Sort
            <select className="input min-h-9 w-auto py-0 text-sm" value={filters.sort}
              onChange={(e) => update({ sort: e.target.value as SortBy })}>
              <option value="priority">Highest priority</option>
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="severity">Most severe</option>
              <option value="supporters">Most supported</option>
            </select>
          </label>
        )}
        {count > 0 && (
          <button type="button" className="text-sm text-brand-700 underline"
            onClick={() => update({ categories: [], statuses: [], minSeverity: 1 })}>
            Clear filters
          </button>
        )}
      </div>

      <div className={`${open ? 'block' : 'hidden'} space-y-3 sm:block`}>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
          {CATEGORIES.map((c) => (
            <Chip key={c.value} on={filters.categories.includes(c.value)}
              onClick={() => update({ categories: toggle<Category>(filters.categories, c.value) })}>
              <span aria-hidden="true">{c.emoji}</span> {c.label}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Status">
          {STATUSES.map((s) => (
            <Chip key={s.value} on={filters.statuses.includes(s.value)}
              onClick={() => update({ statuses: toggle<Status>(filters.statuses, s.value) })}>
              <span className="mr-1 inline-block size-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />
              {s.label}
            </Chip>
          ))}
          <label className="flex items-center gap-2 text-sm text-slate-600">
            Min. severity
            <select className="input min-h-9 w-auto py-0 text-sm" value={filters.minSeverity}
              onChange={(e) => update({ minSeverity: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'Any' : `${n}+ (${SEVERITY_LABELS[n]})`}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </div>
  )
}
