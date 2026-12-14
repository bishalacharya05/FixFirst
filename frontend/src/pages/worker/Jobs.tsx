import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import type { ReportDetail, WorkerJob } from '../../api/types'
import { CategoryTag, SeverityMeter, StatusBadge } from '../../components/Badges'
import { EmptyState, ErrorState, Spinner } from '../../components/States'
import { prepareImage } from '../../lib/image'
import { cldResize, timeAgo } from '../../lib/labels'

function CompleteForm({ job, onDone }: { job: WorkerJob; onDone: () => void }) {
  const qc = useQueryClient()
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [err, setErr] = useState<string | null>(null)

  const m = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('photo', photo!, 'proof.jpg')
      fd.append('note', note.trim())
      return api<ReportDetail>(`/api/worker/jobs/${job.assignment_id}/complete`, { method: 'POST', form: fd })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['worker'] })
      qc.invalidateQueries({ queryKey: ['reports'] })
      qc.invalidateQueries({ queryKey: ['report'] })
      onDone()
    },
  })

  async function choose(file?: File) {
    if (!file) return
    setErr(null)
    try {
      const blob = await prepareImage(file)
      setPhoto(blob)
      setPreview(URL.createObjectURL(blob))
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!photo) return setErr('A photo of the finished repair is required.')
    m.mutate()
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
      <label className="block">
        <span className="label">Proof photo of the fix</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" className="block w-full text-sm"
          onChange={(e) => void choose(e.target.files?.[0])} />
      </label>
      {preview && <img src={preview} alt="Proof preview" className="max-h-48 rounded" />}
      <label className="block">
        <span className="label">Note (optional)</span>
        <input className="input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Filled with cold mix and compacted" />
      </label>
      {(err || m.isError) && <ErrorState message={err ?? m.error!.message} />}
      <button type="submit" className="btn-primary" disabled={m.isPending}>
        {m.isPending ? 'Uploading…' : '✅ Mark fixed'}
      </button>
    </form>
  )
}

function JobCard({ job }: { job: WorkerJob }) {
  const [open, setOpen] = useState(false)
  const r = job.report
  const done = !!job.completed_at
  return (
    <li className="card">
      <div className="flex gap-3">
        <div className="size-20 shrink-0 overflow-hidden rounded bg-slate-100">
          {r.thumbnail_url && <img src={cldResize(r.thumbnail_url, 160, 160)} alt="" className="size-full object-cover" />}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={r.status} />
            <CategoryTag category={r.category} />
            <SeverityMeter severity={r.severity} />
          </div>
          <Link to={`/reports/${r.id}`} className="block font-semibold underline">{r.title}</Link>
          {r.address_hint && <p className="text-sm">📍 {r.address_hint}</p>}
          <p className="text-xs text-slate-500">
            Assigned {timeAgo(job.assigned_at)}{job.assigned_by && ` by ${job.assigned_by.full_name}`}
            {done && ` · closed ${timeAgo(job.completed_at!)}`}
          </p>
        </div>
      </div>
      {job.note && <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-sm text-amber-900">📝 {job.note}</p>}
      {r.description && <p className="mt-2 text-sm text-slate-700">{r.description}</p>}
      {!done && (
        <div className="mt-3 flex flex-wrap gap-2">
          <a className="btn-secondary" target="_blank" rel="noreferrer"
            href={`https://www.openstreetmap.org/directions?to=${r.latitude}%2C${r.longitude}`}>
            🧭 Directions
          </a>
          <button className="btn-primary" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? 'Cancel' : 'Mark fixed…'}
          </button>
        </div>
      )}
      {open && !done && <CompleteForm job={job} onDone={() => setOpen(false)} />}
    </li>
  )
}

export function WorkerJobsPage() {
  const [showDone, setShowDone] = useState(false)
  const q = useQuery({
    queryKey: ['worker', 'jobs', showDone],
    queryFn: () => api<WorkerJob[]>(`/api/worker/jobs${showDone ? '?include_done=true' : ''}`),
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">My jobs</h1>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-brand-700" checked={showDone}
            onChange={(e) => setShowDone(e.target.checked)} />
          Show finished jobs
        </label>
      </div>
      {q.isPending && <Spinner label="Loading jobs…" />}
      {q.isError && <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title="No jobs right now">Jobs an admin assigns to you appear here.</EmptyState>}
      {q.data && q.data.length > 0 && (
        <ul className="space-y-3">
          {q.data.map((j) => (
            <JobCard key={j.assignment_id} job={j} />
          ))}
        </ul>
      )}
    </div>
  )
}
