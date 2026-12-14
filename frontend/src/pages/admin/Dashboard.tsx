import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { api } from '../../api/client'
import type { AdminReportPage, Status } from '../../api/types'
import { CategoryTag, SeverityMeter, StatusBadge } from '../../components/Badges'
import { EmptyState, ErrorState, Spinner } from '../../components/States'
import { cldResize, STATUSES, timeAgo } from '../../lib/labels'

const TABS: { key: string; label: string; statuses: Status[] }[] = [
  { key: 'open', label: 'Open', statuses: ['reported', 'verified', 'in_progress'] },
  ...STATUSES.map((s) => ({ key: s.value, label: s.label, statuses: [s.value] })),
]

export function AdminDashboard() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t.key === params.get('tab')) ?? TABS[0]
  const qs = new URLSearchParams(tab.statuses.map((s) => ['status', s]))
  qs.set('limit', '100')
  const q = useQuery({
    queryKey: ['admin', 'reports', tab.key],
    queryFn: () => api<AdminReportPage>(`/api/admin/reports?${qs}`),
  })

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Admin queue</h1>
        <p className="text-sm text-slate-600">
          Open the report to verify, assign, merge or change its status. Charts and the priority score come in phase 6.
        </p>
      </div>

      <div className="flex flex-wrap gap-1" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab.key === t.key}
            onClick={() => setParams(t.key === 'open' ? {} : { tab: t.key }, { replace: true })}
            className={`min-h-9 rounded-full border px-3 text-sm ${tab.key === t.key ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {q.isPending && <Spinner label="Loading queue…" />}
      {q.isError && <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />}
      {q.data?.total === 0 && <EmptyState title="Nothing here">No reports with this status.</EmptyState>}
      {q.data && q.data.total > 0 && (
        <>
          <p className="text-sm text-slate-500">{q.data.total} report{q.data.total === 1 ? '' : 's'}</p>
          <ul className="space-y-2">
            {q.data.items.map((r) => (
              <li key={r.id}>
                <Link to={`/reports/${r.id}`} className="card flex gap-3 p-3 hover:border-brand-600">
                  <div className="size-16 shrink-0 overflow-hidden rounded bg-slate-100">
                    {r.thumbnail_url && <img src={cldResize(r.thumbnail_url, 128, 128)} alt="" className="size-full object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-400">#{r.id}</span>
                      <StatusBadge status={r.status} />
                      <CategoryTag category={r.category} />
                      <SeverityMeter severity={r.severity} />
                    </div>
                    <p className="mt-0.5 truncate font-medium">{r.title}</p>
                    <p className="text-xs text-slate-500">
                      {timeAgo(r.created_at)} · {r.supporter_count} supporters · by {r.reporter.full_name}
                      {r.address_hint && ` · ${r.address_hint}`}
                    </p>
                    <p className="text-xs">
                      {r.assignee ? (
                        <span className="text-amber-800">👷 {r.assignee.full_name}</span>
                      ) : r.status === 'verified' ? (
                        <span className="font-medium text-violet-700">Needs a field worker</span>
                      ) : r.status === 'reported' ? (
                        <span className="font-medium text-violet-700">Needs verification</span>
                      ) : null}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
