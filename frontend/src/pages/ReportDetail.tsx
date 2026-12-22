import { ArrowLeft, LayoutDashboard, Sparkles } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { Comments } from '../components/Comments'
import { FeedPost } from '../components/FeedPost'
import { HistoryCard, LocationCard, Progress, ProofCard, ReportNotices } from '../components/ReportSections'
import { ErrorState, Spinner } from '../components/States'
import { PriorityBreakdown } from '../components/charts/PriorityBreakdown'
import { categoryLabel } from '../lib/labels'
import { isValidId, useReport } from '../lib/useReport'

/** The public page for one report: the post, its comments, and where the repair is at. */
export function ReportDetailPage() {
  const { id } = useParams()
  const navState = useLocation().state as { justCreated?: boolean; supported?: boolean } | null
  const { user } = useAuth()
  const q = useReport(id)

  if (!isValidId(id)) return <ErrorState message="This report link is not valid." />
  if (q.isPending) return <Spinner label="Loading report…" />
  if (q.isError) {
    const notFound = q.error instanceof ApiError && q.error.status === 404
    return <ErrorState message={notFound ? 'This report does not exist.' : q.error.message} onRetry={notFound ? undefined : () => void q.refetch()} />
  }
  const r = q.data

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/feed" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to the feed
        </Link>
        {user?.role === 'admin' && (
          <Link to={`/admin/reports/${r.id}`} className="btn-ink btn-sm">
            <LayoutDashboard className="size-4" aria-hidden="true" /> Manage in admin panel
          </Link>
        )}
      </div>
      <ReportNotices report={r} navState={navState} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-6">
        <div className="min-w-0 space-y-4">
          <FeedPost report={r} full photos={r.photos.filter((p) => p.kind === 'report')} />
          {r.ai_suggested && (
            <p className="flex items-start gap-2 px-2 text-xs text-slate-500">
              <Sparkles className="size-4 shrink-0 text-violet-500" aria-hidden="true" />
              Started from an AI suggestion
              {(r.ai_suggested.category !== r.category || r.ai_suggested.severity !== r.severity) &&
                ` (AI said: ${categoryLabel(r.ai_suggested.category)}, severity ${r.ai_suggested.severity}; edited by the reporter)`}
              .
            </p>
          )}
          <div className="lg:hidden"><Progress report={r} /></div>
          <ProofCard report={r} />
          <Comments reportId={r.id} closedReason={r.merged_into_id ? `Comments are closed here. Comment on report #${r.merged_into_id} instead.` : undefined} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="hidden lg:block"><Progress report={r} /></div>
          {r.priority && !r.merged_into_id && (
            <section className="card">
              <PriorityBreakdown priority={r.priority} fixed={r.status === 'fixed'} />
            </section>
          )}
          <LocationCard report={r} />
          <HistoryCard report={r} />
        </aside>
      </div>
    </div>
  )
}
