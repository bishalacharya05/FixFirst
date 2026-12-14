import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { api } from '../api/client'
import type { DuplicateReport, ReportDetail } from '../api/types'
import { cldResize, timeAgo } from '../lib/labels'
import { SeverityMeter, StatusBadge } from './Badges'
import { ErrorState } from './States'

/** "Someone already reported this nearby": support theirs, or confirm yours is different. */
export function DuplicatePanel({
  duplicates,
  confirmedDifferent,
  onConfirmDifferent,
}: {
  duplicates: DuplicateReport[]
  confirmedDifferent: boolean
  onConfirmDifferent: (v: boolean) => void
}) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const supportIt = useMutation({
    mutationFn: (id: number) => api<ReportDetail>(`/api/reports/${id}/support`, { method: 'POST' }),
    onSuccess: (r) => {
      qc.setQueryData(['report', r.id], r)
      qc.invalidateQueries({ queryKey: ['reports'] })
      navigate(`/reports/${r.id}`, { state: { supported: true } })
    },
  })

  return (
    <section className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4" aria-live="polite">
      <h2 className="font-semibold text-amber-950">
        Someone may have reported this already
      </h2>
      <p className="mt-1 text-sm text-amber-900">
        {duplicates.length === 1 ? 'This open report is' : 'These open reports are'} the same category within 50 m.
        Supporting an existing report raises its priority, which is usually faster than a new one.
      </p>
      <ul className="mt-3 space-y-2">
        {duplicates.map((d) => (
          <li key={d.id} className="flex gap-3 rounded-lg bg-white p-2 shadow-sm">
            <div className="size-16 shrink-0 overflow-hidden rounded bg-slate-100">
              {d.thumbnail_url && <img src={cldResize(d.thumbnail_url, 128, 128)} alt="" className="size-full object-cover" />}
            </div>
            <div className="min-w-0 flex-1">
              <a href={`/reports/${d.id}`} target="_blank" rel="noreferrer" className="line-clamp-1 font-medium underline">
                {d.title}
              </a>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <StatusBadge status={d.status} />
                <SeverityMeter severity={d.severity} />
                <span>{Math.round(d.distance_m)} m away · {timeAgo(d.created_at)} · {d.supporter_count} supporters</span>
              </div>
            </div>
            <button type="button" className="btn-primary self-center px-3 text-xs" disabled={supportIt.isPending}
              onClick={() => supportIt.mutate(d.id)}>
              {supportIt.isPending && supportIt.variables === d.id ? 'Supporting…' : 'Support this'}
            </button>
          </li>
        ))}
      </ul>
      {supportIt.isError && <div className="mt-2"><ErrorState message={supportIt.error.message} /></div>}
      <label className="mt-3 flex items-start gap-2 text-sm text-amber-950">
        <input type="checkbox" className="mt-0.5 size-4 accent-brand-700" checked={confirmedDifferent}
          onChange={(e) => onConfirmDifferent(e.target.checked)} />
        My report is a different problem. Submit it anyway.
      </label>
    </section>
  )
}
