import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import type { ReportDetail, WorkerJob } from '../../api/types'
import { CategoryTag, SeverityMeter, StatusBadge } from '../../components/Badges'
import { Camera, CircleCheck, HardHat, History, MapPin, MessageCircle, Navigation, StickyNote } from 'lucide-react'
import { EmptyState, ErrorState, Spinner } from '../../components/States'
import { PageHeader } from '../../components/ui'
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
    <form onSubmit={submit} className="mt-4 space-y-4 rounded-2xl bg-emerald-50 p-4 sm:p-5">
      <p className="font-semibold text-emerald-950">Close this job</p>
      <div>
        <span className="label">Proof photo of the fix</span>
        {preview ? (
          <div className="flex items-end gap-3">
            <img src={preview} alt="Proof preview" className="max-h-48 rounded-2xl" />
            <label className="btn-secondary btn-sm cursor-pointer">
              Change
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
                onChange={(e) => void choose(e.target.files?.[0])} />
            </label>
          </div>
        ) : (
          <label className="flex h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-emerald-200 bg-white text-emerald-800 transition hover:border-emerald-400 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500">
            <Camera className="size-6" strokeWidth={1.75} aria-hidden="true" />
            <span className="text-sm font-semibold">Take or choose a photo</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
              onChange={(e) => void choose(e.target.files?.[0])} />
          </label>
        )}
      </div>
      <div>
        <label htmlFor={`note-${job.assignment_id}`} className="label">Note (optional)</label>
        <input id={`note-${job.assignment_id}`} className="input bg-white" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Filled with cold mix and compacted" />
      </div>
      {(err || m.isError) && <ErrorState message={err ?? m.error!.message} />}
      <button type="submit" className="btn-primary w-full sm:w-auto" disabled={m.isPending}>
        <CircleCheck className="size-4" aria-hidden="true" />
        {m.isPending ? 'Uploading…' : 'Mark fixed'}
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
      <div className="flex flex-col gap-4 sm:flex-row">
        <Link to={`/reports/${r.id}`} className="block aspect-[16/10] shrink-0 overflow-hidden rounded-2xl bg-field sm:aspect-square sm:w-36">
          {r.thumbnail_url && <img src={cldResize(r.thumbnail_url, 400, 400)} alt="" className="size-full object-cover" />}
        </Link>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={r.status} />
            <CategoryTag category={r.category} />
            <SeverityMeter severity={r.severity} />
          </div>
          <Link to={`/reports/${r.id}`} className="block text-lg font-semibold tracking-tight text-slate-900 hover:text-brand-700">
            {r.title}
          </Link>
          {r.address_hint && (
            <p className="flex items-center gap-1.5 text-sm text-slate-600">
              <MapPin className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
              {r.address_hint}
            </p>
          )}
          <p className="text-xs text-slate-500">
            Assigned {timeAgo(job.assigned_at)}{job.assigned_by && ` by ${job.assigned_by.full_name}`}
            {done && ` · closed ${timeAgo(job.completed_at!)}`}
          </p>
        </div>
      </div>
      {job.note && (
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <StickyNote className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span><strong>From the admin:</strong> {job.note}</span>
        </p>
      )}
      {r.description && <p className="mt-3 rounded-2xl bg-field px-4 py-3 text-sm text-slate-700">{r.description}</p>}
      <div className="mt-4 grid gap-2 sm:flex">
        {!done && (
          <a className="btn-secondary" target="_blank" rel="noreferrer"
            href={`https://www.openstreetmap.org/directions?to=${r.latitude}%2C${r.longitude}`}>
            <Navigation className="size-4" aria-hidden="true" />
            Directions
          </a>
        )}
        <Link to={`/reports/${r.id}#comments`} className="btn-secondary">
          <MessageCircle className="size-4" aria-hidden="true" />
          {r.comment_count} comment{r.comment_count === 1 ? '' : 's'}
        </Link>
        {!done && (
          <button className={open ? 'btn-ghost' : 'btn-primary'} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? 'Cancel' : <><CircleCheck className="size-4" aria-hidden="true" />Mark fixed…</>}
          </button>
        )}
      </div>
      {open && !done && <CompleteForm job={job} onDone={() => setOpen(false)} />}
    </li>
  )
}

export function WorkerJobsPage({ done = false }: { done?: boolean }) {
  // The API returns open jobs, or open + finished; the finished page keeps only the closed ones.
  const q = useQuery({
    queryKey: ['worker', 'jobs', done],
    queryFn: () => api<WorkerJob[]>(`/api/worker/jobs${done ? '?include_done=true' : ''}`),
    select: (jobs) => (done ? jobs.filter((j) => j.completed_at) : jobs),
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title={done ? 'Finished jobs' : 'Open jobs'}
        description={
          done
            ? 'Repairs you have completed. Open one to see the proof photo and any comments.'
            : 'Repairs assigned to you. Go to the spot, fix it, then mark it fixed with a photo of the finished work.'
        }
      />
      {q.isPending && <Spinner label="Loading jobs…" />}
      {q.isError && <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 &&
        (done ? (
          <EmptyState icon={History} title="Nothing finished yet">Jobs you mark fixed show up here.</EmptyState>
        ) : (
          <EmptyState icon={HardHat} title="No open jobs right now">When an admin assigns you a repair, it appears here.</EmptyState>
        ))}
      {q.data && q.data.length > 0 && (
        <ul className="space-y-4">
          {q.data.map((j) => (
            <JobCard key={j.assignment_id} job={j} />
          ))}
        </ul>
      )}
    </div>
  )
}
