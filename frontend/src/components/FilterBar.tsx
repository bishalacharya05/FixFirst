import { ArrowUpDown, ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import type { Category, SortBy, Status } from '../api/types'
import { activeFilterCount, type ReportFilters } from '../lib/filters'
import { CATEGORIES, SEVERITY_LABELS, STATUSES } from '../lib/labels'
import { CategoryIcon } from './ui'

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v]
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
    <div className="card flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="btn-secondary btn-sm sm:hidden">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Filters{count > 0 && ` (${count})`}
          <ChevronDown className={`size-4 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        <p className="eyebrow hidden sm:block">Filter reports</p>
        {count > 0 && (
          <button type="button" className="btn-ghost btn-sm" onClick={() => update({ categories: [], statuses: [], minSeverity: 1 })}>
            <X className="size-3.5" aria-hidden="true" />
            Clear {count}
          </button>
        )}
        {showSort && (
          <label className="ml-auto flex items-center gap-2 text-sm text-slate-500">
            <ArrowUpDown className="size-4" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Sort</span>
            <select className="input min-h-9 w-auto rounded-full py-0 pr-8 text-sm" value={filters.sort}
              onChange={(e) => update({ sort: e.target.value as SortBy })}>
              <option value="priority">Highest priority</option>
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="severity">Most severe</option>
              <option value="supporters">Most supported</option>
            </select>
          </label>
        )}
      </div>

      <div className={`${open ? 'flex' : 'hidden'} flex-col gap-3 sm:flex`}>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
          {CATEGORIES.map((c) => (
            <button key={c.value} type="button" className="chip" aria-pressed={filters.categories.includes(c.value)}
              onClick={() => update({ categories: toggle<Category>(filters.categories, c.value) })}>
              <CategoryIcon category={c.value} />
              {c.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Status">
          {STATUSES.map((s) => (
            <button key={s.value} type="button" className="chip" aria-pressed={filters.statuses.includes(s.value)}
              onClick={() => update({ statuses: toggle<Status>(filters.statuses, s.value) })}>
              <span className="size-2 rounded-full ring-2 ring-white/60" style={{ background: s.color }} aria-hidden="true" />
              {s.label}
            </button>
          ))}
          <label className="flex items-center gap-2 text-sm text-slate-500 sm:ml-auto">
            Min. severity
            <select className="input min-h-9 w-auto rounded-full py-0 pr-8 text-sm" value={filters.minSeverity}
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
