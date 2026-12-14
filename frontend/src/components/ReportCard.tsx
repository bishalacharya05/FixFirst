import { Link } from 'react-router'
import type { ReportSummary } from '../api/types'
import { cldResize, timeAgo } from '../lib/labels'
import { CategoryTag, SeverityMeter, StatusBadge } from './Badges'
import { PriorityPill } from './charts/PriorityBreakdown'

export function ReportCard({ report }: { report: ReportSummary }) {
  return (
    <Link
      to={`/reports/${report.id}`}
      className="card flex gap-3 p-3 transition hover:border-brand-600 hover:shadow-md"
    >
      <div className="size-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
        {report.thumbnail_url && (
          <img src={cldResize(report.thumbnail_url, 160, 160)} alt="" loading="lazy" className="size-full object-cover" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 font-semibold">{report.title}</h3>
          <StatusBadge status={report.status} />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <CategoryTag category={report.category} />
          <SeverityMeter severity={report.severity} />
          <PriorityPill priority={report.priority} />
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {timeAgo(report.created_at)} · {report.supporter_count} supporter{report.supporter_count === 1 ? '' : 's'}
        </p>
      </div>
    </Link>
  )
}
