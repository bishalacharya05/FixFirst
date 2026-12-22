import { useQuery } from '@tanstack/react-query'
import { Camera, ClipboardList, Eye } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../api/client'
import type { ReportSummary } from '../api/types'
import { FeedPost } from '../components/FeedPost'
import { EmptyState, ErrorState, Spinner } from '../components/States'
import { PageHeader } from '../components/ui'

export function MyReportsPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'following' ? 'following' : 'mine'
  const q = useQuery({
    queryKey: ['reports', 'mine', tab],
    queryFn: () => api<ReportSummary[]>(tab === 'mine' ? '/api/me/reports' : '/api/me/following'),
  })

  return (
    <div className="mx-auto max-w-[42rem] space-y-5">
      <PageHeader
        title="My reports"
        description="Problems you reported, and the ones you support and follow."
        actions={
          <Link to="/reports/new" className="btn-primary">
            <Camera className="size-4" aria-hidden="true" />
            Report a problem
          </Link>
        }
      />

      <div className="seg" role="tablist">
        {(['mine', 'following'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className="seg-item"
            onClick={() => setParams(t === 'mine' ? {} : { tab: t }, { replace: true })}>
            {t === 'mine' ? <ClipboardList className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            {t === 'mine' ? 'Reported by me' : 'Following'}
          </button>
        ))}
      </div>

      {q.isPending && <Spinner label="Loading…" />}
      {q.isError && <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 &&
        (tab === 'mine' ? (
          <EmptyState icon={Camera} title="You haven't reported anything yet"
            action={<Link to="/reports/new" className="btn-primary">Report your first problem</Link>}>
            Spotted a pothole or a broken light? It takes under a minute.
          </EmptyState>
        ) : (
          <EmptyState icon={Eye} title="You're not following any reports">
            Press <strong>Support &amp; follow</strong> on a report to follow its progress here.
          </EmptyState>
        ))}
      {q.data && q.data.length > 0 && (
        <div className="space-y-4">
          {q.data.map((r) => (
            <FeedPost key={r.id} report={r} />
          ))}
        </div>
      )}
    </div>
  )
}
