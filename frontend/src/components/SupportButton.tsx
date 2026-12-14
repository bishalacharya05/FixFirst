import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api } from '../api/client'
import type { ReportDetail } from '../api/types'
import { useAuth } from '../auth/useAuth'

/** Support = follow. Shown to residents who didn't file the report themselves. */
export function SupportButton({ report }: { report: ReportDetail }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const m = useMutation({
    mutationFn: (on: boolean) =>
      api<ReportDetail>(`/api/reports/${report.id}/support`, { method: on ? 'POST' : 'DELETE' }),
    onSuccess: (r) => {
      qc.setQueryData(['report', r.id, user?.id ?? null], r)
      qc.invalidateQueries({ queryKey: ['reports'] })
    },
  })

  if (report.merged_into_id || report.status === 'fixed') return null
  if (!user) {
    return (
      <Link to="/login" className="btn-secondary">
        👍 Log in to support
      </Link>
    )
  }
  if (user.role !== 'resident') return null
  if (user.id === report.reporter.id) {
    return <span className="text-sm text-slate-500">You reported this, so you're following it.</span>
  }

  const on = report.viewer_supports
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => m.mutate(!on)} disabled={m.isPending} aria-pressed={on}
        className={on ? 'btn-secondary border-brand-600 text-brand-800' : 'btn-primary'}>
        {m.isPending ? '…' : on ? '✓ Supporting · following' : '👍 Support & follow'}
      </button>
      <span className="text-xs text-slate-500">
        {on ? 'Tap again to stop supporting.' : 'More supporters = higher priority.'}
      </span>
      {m.isError && <span className="text-sm text-red-700">{m.error.message}</span>}
    </div>
  )
}
