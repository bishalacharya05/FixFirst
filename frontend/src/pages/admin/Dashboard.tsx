import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { api } from '../../api/client'
import type { AdminReportPage, Stats, Status } from '../../api/types'
import { CategoryTag, SeverityMeter, StatusBadge } from '../../components/Badges'
import { BarList, GroupedColumns, StatTile } from '../../components/charts/Charts'
import { PriorityPill } from '../../components/charts/PriorityBreakdown'
import { EmptyState, ErrorState, Spinner } from '../../components/States'
import { categoryEmoji, categoryLabel, cldResize, STATUSES, timeAgo } from '../../lib/labels'

const TABS: { key: string; label: string; statuses: Status[] }[] = [
  { key: 'open', label: 'Open', statuses: ['reported', 'verified', 'in_progress'] },
  ...STATUSES.map((s) => ({ key: s.value, label: s.label, statuses: [s.value] })),
]

const shortDate = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

function Overview() {
  const q = useQuery({ queryKey: ['admin', 'stats'], queryFn: () => api<Stats>('/api/admin/stats') })
  if (q.isPending) return <Spinner label="Loading statistics…" />
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
  const s = q.data

  return (
    <section className="space-y-4" aria-label="Statistics">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Open reports" value={s.open_total} />
        <StatTile label="Fixed in last 30 days" value={s.fixed_last_30_days} />
        <StatTile label="Average time to fix" value={s.avg_days_to_fix === null ? '–' : `${s.avg_days_to_fix} d`} />
        <StatTile label="Duplicates merged" value={s.merged_total} />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="card space-y-3">
          <h2 className="font-semibold">Reports by status</h2>
          <BarList rows={STATUSES.map((st) => ({ key: st.value, label: st.label, value: s.by_status[st.value] ?? 0 }))} />
        </div>
        <div className="card space-y-3">
          <h2 className="font-semibold">Open reports by category</h2>
          <BarList
            empty="No open reports"
            rows={s.open_by_category.map((c) => ({
              key: c.category,
              label: `${categoryEmoji(c.category)} ${categoryLabel(c.category)}`,
              value: c.count,
            }))}
          />
        </div>
      </div>

      <div className="card space-y-3">
        <h2 className="font-semibold">Reported vs fixed, last 8 weeks</h2>
        <GroupedColumns
          title="Reports created and fixed per week, last 8 weeks"
          data={s.weekly}
          xLabel={(d) => shortDate(String(d.week_start))}
          series={[
            { key: 'reported', label: 'Reported', color: 'var(--series-1)' },
            { key: 'fixed', label: 'Fixed', color: 'var(--series-2)' },
          ]}
        />
      </div>

      <div className="card space-y-2">
        <h2 className="font-semibold">⚡ Fix first</h2>
        {s.top_priority.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing open. 🎉</p>
        ) : (
          <ol className="divide-y divide-slate-100">
            {s.top_priority.map((r, i) => (
              <li key={r.id}>
                <Link to={`/reports/${r.id}`} className="flex items-center gap-3 py-2 hover:bg-slate-50">
                  <span className="w-5 text-right text-sm text-slate-400">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{r.title}</span>
                  <StatusBadge status={r.status} />
                  <PriorityPill priority={r.priority} />
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}

function Queue() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t.key === params.get('tab')) ?? TABS[0]
  const qs = new URLSearchParams(tab.statuses.map((s) => ['status', s]))
  qs.set('limit', '100')
  const q = useQuery({
    queryKey: ['admin', 'reports', tab.key],
    queryFn: () => api<AdminReportPage>(`/api/admin/reports?${qs}`),
  })

  return (
    <section className="space-y-3" aria-label="Queue">
      <div>
        <h2 className="text-xl font-bold">Queue</h2>
        <p className="text-sm text-slate-600">Highest priority first. Open a report to verify, assign, merge or change status.</p>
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
                      <PriorityPill priority={r.priority} />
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
    </section>
  )
}

export function AdminDashboard() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Admin dashboard</h1>
      <Overview />
      <Queue />
    </div>
  )
}
