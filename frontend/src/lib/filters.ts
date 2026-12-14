import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { Category, SortBy, Status } from '../api/types'
import { CATEGORIES, STATUSES } from './labels'

export interface ReportFilters {
  view: 'list' | 'map'
  categories: Category[]
  statuses: Status[]
  minSeverity: number
  sort: SortBy
}

const SORTS: SortBy[] = ['newest', 'oldest', 'severity', 'supporters', 'priority']
const validCats = new Set(CATEGORIES.map((c) => c.value))
const validStatuses = new Set(STATUSES.map((s) => s.value))

/** Filters live in the URL so a filtered view can be shared or bookmarked. */
export function useReportFilters() {
  const [params, setParams] = useSearchParams()

  const filters = useMemo<ReportFilters>(() => {
    const sev = Number(params.get('min_severity'))
    const sort = params.get('sort') as SortBy
    return {
      view: params.get('view') === 'map' ? 'map' : 'list',
      categories: params.getAll('category').filter((c): c is Category => validCats.has(c as Category)),
      statuses: params.getAll('status').filter((s): s is Status => validStatuses.has(s as Status)),
      minSeverity: sev >= 1 && sev <= 5 ? sev : 1,
      sort: SORTS.includes(sort) ? sort : 'newest',
    }
  }, [params])

  const update = useCallback(
    (patch: Partial<ReportFilters>) => {
      const next = { ...filters, ...patch }
      const p = new URLSearchParams()
      if (next.view === 'map') p.set('view', 'map')
      next.categories.forEach((c) => p.append('category', c))
      next.statuses.forEach((s) => p.append('status', s))
      if (next.minSeverity > 1) p.set('min_severity', String(next.minSeverity))
      if (next.sort !== 'newest') p.set('sort', next.sort)
      setParams(p, { replace: true })
    },
    [filters, setParams],
  )

  return { filters, update }
}

export function activeFilterCount(f: ReportFilters): number {
  return f.categories.length + f.statuses.length + (f.minSeverity > 1 ? 1 : 0)
}

/** Query string for GET /api/reports (without view/paging). */
export function filterQuery(f: ReportFilters, extra: Record<string, string | number> = {}): string {
  const p = new URLSearchParams()
  f.categories.forEach((c) => p.append('category', c))
  f.statuses.forEach((s) => p.append('status', s))
  if (f.minSeverity > 1) p.set('min_severity', String(f.minSeverity))
  p.set('sort', f.sort)
  Object.entries(extra).forEach(([k, v]) => p.set(k, String(v)))
  return p.toString()
}
