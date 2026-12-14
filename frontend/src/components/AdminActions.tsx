import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api/client'
import type { DuplicateReport, ReportDetail, Status, User } from '../api/types'
import { statusInfo } from '../lib/labels'
import { ErrorState } from './States'

const NEXT: Partial<Record<Status, Status>> = { reported: 'verified', verified: 'in_progress', in_progress: 'fixed' }

/** Admin panel on the report page: move status, assign a worker, merge a duplicate. */
export function AdminActions({ report }: { report: ReportDetail }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [note, setNote] = useState('')
  const [workerId, setWorkerId] = useState('')
  const [mergeInto, setMergeInto] = useState('')

  const refresh = (r: ReportDetail) => {
    qc.invalidateQueries({ queryKey: ['report'] })
    qc.invalidateQueries({ queryKey: ['reports'] })
    qc.invalidateQueries({ queryKey: ['admin'] })
    setNote('')
    return r
  }

  const workers = useQuery({
    queryKey: ['admin', 'users', 'worker'],
    queryFn: () => api<User[]>('/api/admin/users?role=worker'),
  })
  const nearby = useQuery({
    queryKey: ['duplicates', 'admin', report.id],
    queryFn: () =>
      api<DuplicateReport[]>(
        `/api/reports/duplicates?${new URLSearchParams({
          category: report.category,
          latitude: String(report.latitude),
          longitude: String(report.longitude),
          exclude_id: String(report.id),
        })}`,
      ),
    enabled: !report.merged_into_id && report.status !== 'fixed',
  })

  const status = useMutation({
    mutationFn: (to: Status) =>
      api<ReportDetail>(`/api/admin/reports/${report.id}/status`, { method: 'PATCH', json: { status: to, note } }),
    onSuccess: refresh,
  })
  const assign = useMutation({
    mutationFn: () =>
      api<ReportDetail>(`/api/admin/reports/${report.id}/assign`, {
        method: 'POST',
        json: { worker_id: Number(workerId), note },
      }),
    onSuccess: refresh,
  })
  const merge = useMutation({
    mutationFn: (into: number) =>
      api<ReportDetail>(`/api/admin/reports/${report.id}/merge`, { method: 'POST', json: { into_id: into } }),
    onSuccess: (r) => {
      refresh(r)
      navigate(`/reports/${r.id}`)
    },
  })
  const error = status.error ?? assign.error ?? merge.error

  if (report.merged_into_id) return null
  const next = NEXT[report.status]
  const canAssign = report.status === 'verified' || report.status === 'in_progress'

  return (
    <section className="card space-y-4 border-violet-200 bg-violet-50/40">
      <h2 className="font-semibold">🛠️ Admin actions</h2>

      <div>
        <label htmlFor="admin-note" className="label">Note for the history (optional)</label>
        <input id="admin-note" className="input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Checked on site, about 40 cm wide" />
      </div>

      {next && (
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={status.isPending} onClick={() => status.mutate(next)}>
            Mark {statusInfo(next).label.toLowerCase()}
          </button>
          {next !== 'fixed' && report.status !== 'reported' && (
            <button className="btn-secondary" disabled={status.isPending} onClick={() => status.mutate('fixed')}>
              Mark fixed (no proof photo)
            </button>
          )}
        </div>
      )}

      {canAssign && (
        <div className="space-y-2">
          <label htmlFor="worker" className="label">
            {report.is_assigned ? 'Reassign to a field worker' : 'Assign to a field worker'}
          </label>
          <div className="flex flex-wrap gap-2">
            <select id="worker" className="input w-auto min-w-48" value={workerId} onChange={(e) => setWorkerId(e.target.value)}>
              <option value="">Choose a worker…</option>
              {workers.data?.map((w) => (
                <option key={w.id} value={w.id}>{w.full_name}</option>
              ))}
            </select>
            <button className="btn-primary" disabled={!workerId || assign.isPending} onClick={() => assign.mutate()}>
              {assign.isPending ? 'Assigning…' : 'Assign'}
            </button>
          </div>
          {workers.data?.length === 0 && <p className="text-sm text-slate-500">No field worker accounts exist yet.</p>}
        </div>
      )}
      {report.status === 'reported' && (
        <p className="text-sm text-slate-500">Verify the report before assigning it to a field worker.</p>
      )}

      {report.status !== 'fixed' && (
        <div className="space-y-2">
          <p className="label">Merge as a duplicate into another report</p>
          {nearby.data && nearby.data.length > 0 && (
            <ul className="space-y-1 text-sm">
              {nearby.data.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 rounded bg-white px-2 py-1">
                  <span className="truncate">
                    #{d.id} {d.title} <span className="text-slate-500">· {Math.round(d.distance_m)} m</span>
                  </span>
                  <button className="btn-secondary min-h-8 px-2 text-xs" disabled={merge.isPending}
                    onClick={() => confirm(`Merge #${report.id} into #${d.id}?`) && merge.mutate(d.id)}>
                    Merge into #{d.id}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <input className="input w-40" inputMode="numeric" placeholder="Report #" value={mergeInto}
              onChange={(e) => setMergeInto(e.target.value.replace(/\D/g, ''))} />
            <button className="btn-secondary" disabled={!mergeInto || merge.isPending}
              onClick={() => confirm(`Merge #${report.id} into #${mergeInto}?`) && merge.mutate(Number(mergeInto))}>
              Merge
            </button>
          </div>
        </div>
      )}

      {error && <ErrorState message={error.message} />}
    </section>
  )
}
