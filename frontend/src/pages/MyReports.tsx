import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { api } from '../api/client'
import type { ReportSummary } from '../api/types'
import { ReportCard } from '../components/ReportCard'
import { EmptyState, ErrorState, Spinner } from '../components/States'

export function MyReportsPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'following' ? 'following' : 'mine'
  const q = useQuery({
    queryKey: ['reports', tab],
    queryFn: () => api<ReportSummary[]>(tab === 'mine' ? '/api/me/reports' : '/api/me/following'),
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">My reports</h1>
        <Link to="/reports/new" className="btn-primary">+ Report</Link>
      </div>

      <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5" role="tablist">
        {(['mine', 'following'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t}
            onClick={() => setParams(t === 'mine' ? {} : { tab: t }, { replace: true })}
            className={`min-h-9 rounded-md px-4 text-sm font-medium ${tab === t ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            {t === 'mine' ? 'Reported by me' : 'Following'}
          </button>
        ))}
      </div>

      {q.isPending && <Spinner label="Loading…" />}
      {q.isError && <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 &&
        (tab === 'mine' ? (
          <EmptyState title="You haven't reported anything yet">
            <Link to="/reports/new" className="text-brand-700 underline">Report your first problem</Link>
          </EmptyState>
        ) : (
          <EmptyState title="You're not following any reports">
            Tap <strong>👍 Support &amp; follow</strong> on a report to follow its progress here.
          </EmptyState>
        ))}
      {q.data && q.data.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {q.data.map((r) => (
            <li key={r.id}>
              <ReportCard report={r} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
