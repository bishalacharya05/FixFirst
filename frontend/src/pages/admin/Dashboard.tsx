import { useQuery } from '@tanstack/react-query'
import { BadgeCheck, CircleCheck, ClipboardCheck, GitMerge, Inbox, ListChecks, Timer, TrendingUp, UserCog, Zap } from 'lucide-react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import type { Stats } from '../../api/types'
import { useAuth } from '../../auth/useAuth'
import { BarList, GroupedColumns, StatTile } from '../../components/charts/Charts'
import { PriorityPill } from '../../components/charts/PriorityBreakdown'
import { ErrorState, Spinner } from '../../components/States'
import { CategoryIcon, PageHeader, SectionTitle } from '../../components/ui'
import { categoryLabel, STATUSES, timeAgo } from '../../lib/labels'

const shortDate = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

function Welcome({ s }: { s: Stats }) {
  const { user } = useAuth()
  const toVerify = s.by_status.reported ?? 0
  const toAssign = s.by_status.verified ?? 0
  return (
    <section className="card relative flex flex-col overflow-hidden">
      {/* decorative dot grid */}
      <div className="pointer-events-none absolute top-6 right-6 grid grid-cols-10 gap-2 [mask-image:linear-gradient(to_left,black,transparent)] max-sm:hidden" aria-hidden="true">
        {Array.from({ length: 40 }, (_, i) => (
          <span key={i} className="size-2 rounded-full bg-brand-100" />
        ))}
      </div>
      <p className="relative text-sm font-medium text-slate-500">Welcome back</p>
      <p className="relative mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{user?.full_name}</p>
      <p className="relative mt-3 max-w-md text-slate-500">
        {toVerify + toAssign === 0
          ? 'Nothing is waiting for you. New reports will appear in the queue below.'
          : `${toVerify} report${toVerify === 1 ? '' : 's'} to verify and ${toAssign} to assign to a field worker.`}
      </p>
      <div className="relative mt-auto flex flex-wrap gap-3 pt-6">
        <Link to="/admin/reports?tab=reported" className="btn-primary">
          <ClipboardCheck className="size-4" aria-hidden="true" />
          Verify new reports
        </Link>
        <Link to="/admin/reports?tab=verified" className="btn-ink">
          <UserCog className="size-4" aria-hidden="true" />
          Assign workers
        </Link>
      </div>
    </section>
  )
}

function Overview() {
  const q = useQuery({ queryKey: ['admin', 'stats'], queryFn: () => api<Stats>('/api/admin/stats') })
  if (q.isPending) return <Spinner label="Loading statistics…" />
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
  const s = q.data

  return (
    <div className="space-y-4 xl:space-y-5">
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] xl:gap-5" aria-label="Summary">
        <Welcome s={s} />
        <div className="grid grid-cols-2 gap-4 xl:gap-5">
          <StatTile icon={Inbox} label="Open" value={s.open_total} />
          <StatTile icon={CircleCheck} label="Fixed, 30 days" value={s.fixed_last_30_days} />
          <StatTile icon={Timer} label="Avg. time to fix" value={s.avg_days_to_fix === null ? '–' : `${s.avg_days_to_fix} d`} />
          <StatTile icon={GitMerge} label="Merged" value={s.merged_total} />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:gap-5" aria-label="Charts">
      <div className="card">
        <SectionTitle icon={TrendingUp}>Reported vs fixed</SectionTitle>
        <p className="-mt-2 mb-4 text-sm text-slate-500">Per week, last 8 weeks</p>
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
      <div className="card">
        <SectionTitle icon={Zap}>Fix first</SectionTitle>
        {s.top_priority.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">Nothing open. 🎉</p>
        ) : (
          <ol className="space-y-1.5">
            {s.top_priority.map((r, i) => (
              <li key={r.id}>
                <Link to={`/admin/reports/${r.id}`} className="group flex items-center gap-3 rounded-2xl px-3 py-2.5 transition hover:bg-field">
                  <span className="w-5 text-sm font-semibold text-slate-300 tabular-nums">{i + 1}</span>
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-field text-slate-600 group-hover:bg-white">
                    <CategoryIcon category={r.category} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-slate-900">{r.title}</span>
                    <span className="block text-xs text-slate-500">{categoryLabel(r.category)} · {timeAgo(r.created_at)}</span>
                  </span>
                  <PriorityPill priority={r.priority} />
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="card">
        <SectionTitle icon={ListChecks}>Reports by status</SectionTitle>
        <BarList rows={STATUSES.map((st) => ({ key: st.value, label: st.label, value: s.by_status[st.value] ?? 0 }))} />
      </div>
      <div className="card">
        <SectionTitle icon={BadgeCheck}>Open reports by category</SectionTitle>
        <BarList
          empty="No open reports"
          rows={s.open_by_category.map((c) => ({
            key: c.category,
            label: (
              <span className="inline-flex items-center gap-2">
                <CategoryIcon category={c.category} className="size-4 text-slate-400" />
                {categoryLabel(c.category)}
              </span>
            ),
            value: c.count,
          }))}
        />
      </div>
      </section>
    </div>
  )
}

export function AdminDashboard() {
  return (
    <div>
      <PageHeader title="Dashboard" description="What's open, what's fixed, and what to fix next." />
      <Overview />
    </div>
  )
}
