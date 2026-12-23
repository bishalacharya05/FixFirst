import { useState } from 'react'
import type { Category, Status } from '../../api/types'
import { ReportMap } from '../../components/ReportMap'
import { PageHeader, Select } from '../../components/ui'
import type { ReportFilters } from '../../lib/filters'
import { CATEGORIES } from '../../lib/labels'

/** Same groups as the Reports tabs, named after the admin's next job. */
const TABS: { key: string; label: string; statuses: Status[] }[] = [
  { key: 'open', label: 'All open', statuses: ['reported', 'verified', 'in_progress'] },
  { key: 'reported', label: 'To verify', statuses: ['reported'] },
  { key: 'verified', label: 'To assign', statuses: ['verified'] },
  { key: 'in_progress', label: 'In progress', statuses: ['in_progress'] },
  { key: 'fixed', label: 'Fixed', statuses: ['fixed'] },
]

/** Where the problems are: plan crews by area. Pins open the report in the admin panel. */
export function AdminMapPage() {
  const [tab, setTab] = useState(TABS[0])
  const [category, setCategory] = useState<Category | ''>('')
  const filters: ReportFilters = {
    view: 'map',
    statuses: tab.statuses,
    categories: category ? [category] : [],
    minSeverity: 1,
    sort: 'priority',
  }

  return (
    <section className="space-y-4">
      <PageHeader title="Map" description="See where problems cluster and plan which crew goes where. Click a pin to open the report." />
      <div className="flex flex-wrap items-center gap-3">
        <div className="seg max-w-full overflow-x-auto" role="tablist" aria-label="Status">
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab.key === t.key} className="seg-item shrink-0" onClick={() => setTab(t)}>
              {t.label}
            </button>
          ))}
        </div>
        <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value as Category | '')}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </Select>
      </div>
      <ReportMap filters={filters} reportHref={(id) => `/admin/reports/${id}`} />
    </section>
  )
}
