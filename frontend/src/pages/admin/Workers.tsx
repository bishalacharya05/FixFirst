import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, HardHat, Mail, UserPlus, Users, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import type { User, WorkerOverview } from '../../api/types'
import { StatusBadge } from '../../components/Badges'
import { EmptyState, ErrorState, Notice, Spinner } from '../../components/States'
import { Avatar, CategoryIcon, PageHeader } from '../../components/ui'
import { timeAgo } from '../../lib/labels'

/** Admin creates a field-worker login; the worker then sees only the jobs assigned to them. */
function AddWorkerForm({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const create = useMutation({
    mutationFn: () =>
      api<User>('/api/admin/workers', { method: 'POST', json: { full_name: fullName, email, password } }),
    onSuccess: () => {
      // Refreshes this list and the "assign to" dropdown on report pages.
      void qc.invalidateQueries({ queryKey: ['admin', 'workers'] })
      setFullName('')
      setEmail('')
      setPassword('')
    },
  })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    create.mutate()
  }

  return (
    <form onSubmit={onSubmit} className="card mb-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Add a field worker</h2>
        <button type="button" onClick={onClose} className="btn-ghost size-10 px-0" aria-label="Close">
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <label htmlFor="w-name" className="label">Full name</label>
          <input id="w-name" required minLength={2} maxLength={100} className="input" autoComplete="off"
            value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>
        <div>
          <label htmlFor="w-email" className="label">Email</label>
          <input id="w-email" type="email" required className="input" autoComplete="off"
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label htmlFor="w-password" className="label">Temporary password</label>
          <input id="w-password" type="text" required minLength={8} maxLength={128} className="input" autoComplete="new-password"
            value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="hint">At least 8 characters. Share it with the worker; they can change it under Account.</p>
        </div>
      </div>
      {create.isError && <ErrorState message={create.error.message} />}
      {create.isSuccess && (
        <Notice tone="success">
          Created <strong>{create.data.full_name}</strong>. They can log in as <strong>{create.data.email}</strong> and
          will see only the jobs you assign to them.
        </Notice>
      )}
      <button type="submit" disabled={create.isPending} className="btn-primary">
        {create.isPending ? 'Creating…' : 'Create account'}
      </button>
    </form>
  )
}

/** Who is working on what. */
export function AdminWorkersPage() {
  const q = useQuery({ queryKey: ['admin', 'workers'], queryFn: () => api<WorkerOverview[]>('/api/admin/workers') })
  const [adding, setAdding] = useState(false)

  return (
    <div>
      <PageHeader
        title="Field workers"
        description="Each crew's open jobs. Assign new jobs from a verified report."
        actions={!adding && (
          <button onClick={() => setAdding(true)} className="btn-primary">
            <UserPlus className="size-5" aria-hidden="true" /> Add field worker
          </button>
        )}
      />
      {adding && <AddWorkerForm onClose={() => setAdding(false)} />}
      {q.isPending && <Spinner label="Loading field workers…" />}
      {q.isError && <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && (
        <EmptyState icon={Users} title="No field worker accounts yet">
          Use “Add field worker” to create the first one.
        </EmptyState>
      )}
      <div className="grid gap-4 lg:grid-cols-2 xl:gap-5">
        {q.data?.map(({ worker: w, open_jobs, done_jobs }) => (
          <section key={w.id} className="card flex flex-col">
            <div className="flex items-center gap-4">
              <Avatar name={w.full_name} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-semibold tracking-tight">{w.full_name}</p>
                <p className="flex items-center gap-1.5 truncate text-sm text-slate-500">
                  <Mail className="size-3.5 shrink-0" aria-hidden="true" /> {w.email}
                </p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${open_jobs.length === 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>
                {open_jobs.length === 0 ? 'Free' : 'Busy'}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-field p-4">
                <p className="flex items-center gap-1.5 text-sm text-slate-500"><HardHat className="size-4" aria-hidden="true" /> Open jobs</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{open_jobs.length}</p>
              </div>
              <div className="rounded-2xl bg-field p-4">
                <p className="flex items-center gap-1.5 text-sm text-slate-500"><CircleCheck className="size-4" aria-hidden="true" /> Finished</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{done_jobs}</p>
              </div>
            </div>

            {open_jobs.length > 0 && (
              <ul className="mt-4 space-y-1">
                {open_jobs.map((j) => (
                  <li key={j.assignment_id}>
                    <Link to={`/admin/reports/${j.report.id}`} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-field">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-field text-slate-600">
                        <CategoryIcon category={j.report.category} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">{j.report.title}</span>
                        <span className="block text-xs text-slate-500">Assigned {timeAgo(j.assigned_at)}</span>
                      </span>
                      <StatusBadge status={j.report.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}
