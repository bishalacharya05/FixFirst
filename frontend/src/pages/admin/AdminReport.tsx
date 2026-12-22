import { ExternalLink, MessageSquare, Sparkles } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { AdminActions } from '../../components/AdminActions'
import { CategoryTag, SeverityMeter, StatusBadge } from '../../components/Badges'
import { Comments } from '../../components/Comments'
import { PriorityBreakdown } from '../../components/charts/PriorityBreakdown'
import { HistoryCard, LocationCard, Progress, ProofCard, ReportNotices } from '../../components/ReportSections'
import { ErrorState, Spinner } from '../../components/States'
import { PageHeader, SectionTitle } from '../../components/ui'
import { categoryLabel, cldResize, timeAgo } from '../../lib/labels'
import { isValidId, useReport } from '../../lib/useReport'

/** One report in the admin panel: check it, then verify, assign, merge or reply. */
export function AdminReportPage() {
  const { id } = useParams()
  const q = useReport(id)

  if (!isValidId(id)) return <ErrorState message="This report link is not valid." />
  if (q.isPending) return <Spinner label="Loading report…" />
  if (q.isError) {
    const notFound = q.error instanceof ApiError && q.error.status === 404
    return <ErrorState message={notFound ? 'This report does not exist.' : q.error.message} onRetry={notFound ? undefined : () => void q.refetch()} />
  }
  const r = q.data
  const photos = r.photos.filter((p) => p.kind === 'report')

  return (
    <div className="space-y-5">
      <PageHeader
        back={{ to: '/admin/reports', label: 'All reports' }}
        eyebrow={
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={r.status} />
            <CategoryTag category={r.category} />
            <SeverityMeter severity={r.severity} />
            <span className="text-xs text-slate-400">#{r.id}</span>
          </div>
        }
        title={r.title}
        description={`Posted by ${r.reporter.full_name} · ${timeAgo(r.created_at)} · ${r.supporter_count} supporters · ${r.comment_count} comments`}
        actions={
          <Link to={`/reports/${r.id}`} className="btn-secondary">
            <ExternalLink className="size-4" aria-hidden="true" /> View public post
          </Link>
        }
      />
      <ReportNotices report={r} navState={null} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-5">
          {photos.map((p) => (
            <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-3xl bg-white p-1.5">
              <img src={cldResize(p.url, 1200)} alt={`Photo of: ${r.title}`} className="max-h-[30rem] w-full rounded-[1.25rem] bg-field object-contain" />
            </a>
          ))}
          <section className="card">
            <SectionTitle icon={MessageSquare}>Note from the resident</SectionTitle>
            {r.description ? <p className="whitespace-pre-line text-slate-700">{r.description}</p> : <p className="text-sm text-slate-400">No note added.</p>}
            {r.address_hint && <p className="mt-3 text-sm text-slate-500">Landmark: {r.address_hint}</p>}
            {r.ai_suggested && (
              <p className="mt-4 flex items-start gap-2 rounded-2xl bg-violet-50 px-4 py-3 text-xs text-violet-900">
                <Sparkles className="size-4 shrink-0" aria-hidden="true" />
                <span>
                  AI suggested {categoryLabel(r.ai_suggested.category)}, severity {r.ai_suggested.severity}
                  {r.ai_suggested.category === r.category && r.ai_suggested.severity === r.severity ? ' (kept by the resident).' : ' (changed by the resident).'}
                </span>
              </p>
            )}
          </section>
          <ProofCard report={r} />
          <Comments reportId={r.id} closedReason={r.merged_into_id ? `Merged into #${r.merged_into_id}; comments are closed here.` : undefined} />
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          <Progress report={r} />
          <AdminActions report={r} />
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
