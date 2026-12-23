import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, HardHat } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../../api/client'
import type { AdminReportPage, Status } from '../../api/types'
import { CategoryTag, SeverityMeter, StatusBadge } from '../../components/Badges'
import { PriorityPill } from '../../components/charts/PriorityBreakdown'
import { EmptyState, ErrorState, Spinner } from '../../components/States'
import { PageHeader } from '../../components/ui'
import { cldResize, timeAgo } from '../../lib/labels'

/**
 * Tabs are named after the admin's next job. The keys are the statuses, so links such as
 * /admin/reports?tab=verified (the dashboard's "Assign workers" button) keep working.
 * A report must be verified before it can be assigned, so "To assign" holds the verified ones.
 */
const TABS: { key: string; label: string; statuses: Status[]; hint: string }[] = [
  { key: 'open', label: 'All open', statuses: ['reported', 'verified', 'in_progress'], hint: 'Everything that isn’t fixed yet, most urgent first.' },
  { key: 'reported', label: 'To verify', statuses: ['reported'], hint: 'New reports. Check each one is real, then verify it (or merge it into an existing report).' },
  { key: 'verified', label: 'To assign', statuses: ['verified'], hint: 'Verified and waiting for a field worker. Open a report to assign one.' },
  { key: 'in_progress', label: 'In progress', statuses: ['in_progress'], hint: 'A field worker is on it. It’s closed when they upload a photo of the fix.' },
  { key: 'fixed', label: 'Fixed', statuses: ['fixed'], hint: 'Done, with a proof photo.' },
]

export function AdminReportsPage() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t.key === params.get('tab')) ?? TABS[0]
  const qs = new URLSearchParams(tab.statuses.map((s) => ['status', s]))
  qs.set('limit', '100')
  const q = useQuery({
    queryKey: ['admin', 'reports', tab.key],
    queryFn: () => api<AdminReportPage>(`/api/admin/reports?${qs}`),
  })

  return (
    <section className="space-y-4">
      <PageHeader
        title="Reports"
        description="Most urgent first. Open a report to verify it, assign a field worker, merge a duplicate or reply to residents."
      />
      <div>
        <div className="seg max-w-full overflow-x-auto" role="tablist">
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab.key === t.key} className="seg-item shrink-0"
              onClick={() => setParams(t.key === 'open' ? {} : { tab: t.key }, { replace: true })}>
              {t.label}
            </button>
          ))}
        </div>
        <p className="mt-2 px-1 text-sm text-slate-500">{tab.hint}</p>
      </div>

      {q.isPending && <Spinner label="Loading queue…" />}
      {q.isError && <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />}
      {q.data?.total === 0 && <EmptyState title="Nothing here">No reports in “{tab.label}” right now.</EmptyState>}
      {q.data && q.data.total > 0 && (
        <div className="card p-2 sm:p-3">
          <div className="hidden grid-cols-[minmax(0,1fr)_8rem_5rem_9rem] gap-4 rounded-2xl bg-field px-4 py-3 md:grid">
            {['Report', 'Status', 'Priority', 'Next step'].map((h) => (
              <span key={h} className="text-[0.6875rem] font-semibold tracking-wider text-slate-500 uppercase">{h}</span>
            ))}
          </div>
          <ul>
            {q.data.items.map((r) => (
              <li key={r.id}>
                <Link to={`/admin/reports/${r.id}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-2xl px-3 py-3 transition hover:bg-brand-25 md:grid-cols-[minmax(0,1fr)_8rem_5rem_9rem] md:px-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="size-14 shrink-0 overflow-hidden rounded-xl bg-field">
                      {r.thumbnail_url && <img src={cldResize(r.thumbnail_url, 112, 112)} alt="" className="size-full object-cover" />}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">
                        <span className="mr-1.5 text-xs font-normal text-slate-400">#{r.id}</span>
                        {r.title}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <CategoryTag category={r.category} />
                        <SeverityMeter severity={r.severity} />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {timeAgo(r.created_at)} · {r.supporter_count} supporters · {r.comment_count} comments · by {r.reporter.full_name}
                      </p>
                    </div>
                  </div>
                  <div className="md:order-none"><StatusBadge status={r.status} /></div>
                  <div className="hidden md:block"><PriorityPill priority={r.priority} /></div>
                  <div className="col-span-2 text-xs md:col-span-1">
                    {r.assignee ? (
                      <span className="inline-flex items-center gap-1.5 text-amber-800">
                        <HardHat className="size-3.5" aria-hidden="true" />
                        {r.assignee.full_name}
                      </span>
                    ) : r.status === 'verified' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-brand-700">Assign a worker <ArrowUpRight className="size-3.5" aria-hidden="true" /></span>
                    ) : r.status === 'reported' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-brand-700">Verify <ArrowUpRight className="size-3.5" aria-hidden="true" /></span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <p className="px-4 py-2 text-xs text-slate-400">{q.data.total} report{q.data.total === 1 ? '' : 's'}</p>
        </div>
      )}
    </section>
  )
}
