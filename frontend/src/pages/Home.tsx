import { Link } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { FilterBar } from '../components/FilterBar'
import { ReportList } from '../components/ReportList'
import { ReportMap } from '../components/ReportMap'
import { useReportFilters } from '../lib/filters'

export function HomePage() {
  const { user } = useAuth()
  const { filters, update } = useReportFilters()
  const clear = () => update({ categories: [], statuses: [], minSeverity: 1 })

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Problems reported in your area</h1>
          <p className="mt-1 max-w-prose text-sm text-slate-600">
            Potholes, broken streetlights, water leaks and garbage, reported by residents.
          </p>
        </div>
        {user?.role === 'resident' ? (
          <Link to="/reports/new" className="btn-primary">📷 Report a problem</Link>
        ) : !user ? (
          <Link to="/register" className="btn-primary">Sign up to report</Link>
        ) : null}
      </section>

      <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5" role="tablist" aria-label="View">
        {(['list', 'map'] as const).map((v) => (
          <button key={v} role="tab" aria-selected={filters.view === v} onClick={() => update({ view: v })}
            className={`min-h-9 rounded-md px-4 text-sm font-medium ${filters.view === v ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            {v === 'list' ? '☰ List' : '🗺️ Map'}
          </button>
        ))}
      </div>

      <FilterBar filters={filters} update={update} showSort={filters.view === 'list'} />

      {filters.view === 'map' ? <ReportMap filters={filters} /> : <ReportList filters={filters} onClear={clear} />}
    </div>
  )
}
