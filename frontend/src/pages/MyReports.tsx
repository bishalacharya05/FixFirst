import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api } from '../api/client'
import type { ReportSummary } from '../api/types'
import { ReportCard } from '../components/ReportCard'
import { EmptyState, ErrorState, Spinner } from '../components/States'

export function MyReportsPage() {
  const q = useQuery({ queryKey: ['reports', 'mine'], queryFn: () => api<ReportSummary[]>('/api/me/reports') })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">My reports</h1>
        <Link to="/reports/new" className="btn-primary">+ Report</Link>
      </div>
      <p className="text-sm text-slate-500">Reports you follow by supporting them will appear here in a later phase.</p>

      {q.isPending && <Spinner label="Loading your reports…" />}
      {q.isError && <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && (
        <EmptyState title="You haven't reported anything yet">
          <Link to="/reports/new" className="text-brand-700 underline">Report your first problem</Link>
        </EmptyState>
      )}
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
