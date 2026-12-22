import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LogIn, MessageCircle, SendHorizontal } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { api } from '../api/client'
import type { Comment } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { timeAgo } from '../lib/labels'
import { ErrorState, Spinner } from './States'
import { Avatar, RoleTag } from './ui'

/** Public comment thread on a report. Anyone can read; logged-in users can write. */
export function Comments({ reportId, closedReason }: { reportId: number; closedReason?: string }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const location = useLocation()
  const [body, setBody] = useState('')

  const q = useQuery({
    queryKey: ['comments', reportId],
    queryFn: () => api<Comment[]>(`/api/reports/${reportId}/comments`),
  })
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['comments', reportId] })
    qc.invalidateQueries({ queryKey: ['report', reportId] })
    qc.invalidateQueries({ queryKey: ['reports'] })
  }
  const add = useMutation({
    mutationFn: (text: string) => api<Comment>(`/api/reports/${reportId}/comments`, { method: 'POST', json: { body: text } }),
    onSuccess: () => {
      setBody('')
      refresh()
    },
  })
  const remove = useMutation({
    mutationFn: (id: number) => api<void>(`/api/comments/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  })

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (body.trim()) add.mutate(body.trim())
  }

  return (
    <section id="comments" className="card scroll-mt-24">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold tracking-tight">
        <MessageCircle className="size-5 text-slate-400" aria-hidden="true" />
        Comments{q.data ? ` (${q.data.length})` : ''}
      </h2>

      {q.isPending && <Spinner label="Loading comments…" />}
      {q.isError && <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && (
        <p className="mb-4 rounded-2xl bg-field px-4 py-3 text-sm text-slate-500">
          No comments yet. Is it still a problem? Let others know.
        </p>
      )}

      {q.data && q.data.length > 0 && (
        <ul className="mb-5 space-y-4">
          {q.data.map((c) => {
            const canDelete = !!user && (user.id === c.author.id || user.role === 'admin')
            return (
              <li key={c.id} className="flex gap-3">
                <Avatar name={c.author.full_name} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className={`inline-block max-w-full rounded-2xl px-4 py-2.5 ${c.author.role === 'resident' ? 'bg-field' : 'bg-brand-25 ring-1 ring-brand-100'}`}>
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                      {c.author.full_name}
                      <RoleTag role={c.author.role} />
                    </p>
                    <p className="mt-0.5 text-[0.9375rem] break-words whitespace-pre-line text-slate-800">{c.body}</p>
                  </div>
                  <p className="mt-1 flex gap-3 px-2 text-xs text-slate-500">
                    <time dateTime={c.created_at} title={new Date(c.created_at).toLocaleString()}>{timeAgo(c.created_at)}</time>
                    {canDelete && (
                      <button className="font-semibold hover:text-red-700 hover:underline" disabled={remove.isPending}
                        onClick={() => confirm('Delete this comment?') && remove.mutate(c.id)}>
                        Delete
                      </button>
                    )}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {remove.isError && <div className="mb-4"><ErrorState message={remove.error.message} /></div>}

      {closedReason ? (
        <p className="rounded-2xl bg-field px-4 py-3 text-sm text-slate-500">{closedReason}</p>
      ) : user ? (
        <form onSubmit={onSubmit} className="flex items-start gap-3">
          <Avatar name={user.full_name} size="sm" />
          <div className="min-w-0 flex-1">
            <label htmlFor={`comment-${reportId}`} className="sr-only">Write a comment</label>
            <div className="flex items-end gap-2 rounded-[1.25rem] bg-field p-1.5 pl-4 focus-within:bg-white focus-within:shadow-[inset_0_0_0_1.5px_var(--color-brand-500),0_0_0_4px_var(--color-brand-100)]">
              <textarea id={`comment-${reportId}`} rows={1} maxLength={500} value={body}
                onChange={(e) => setBody(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    onSubmit(e)
                  }
                }}
                placeholder={user.role === 'resident' ? 'Still a problem? Write a comment…' : 'Write an official update…'}
                className="max-h-40 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-[0.9375rem] outline-none [field-sizing:content] placeholder:text-slate-400" />
              <button type="submit" disabled={!body.trim() || add.isPending} aria-label="Post comment"
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white transition hover:bg-brand-700 disabled:bg-slate-300">
                <SendHorizontal className="size-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-1 px-2 text-xs text-slate-400">Enter to post · Shift + Enter for a new line · {body.length}/500</p>
            {add.isError && <div className="mt-2"><ErrorState message={add.error.message} /></div>}
          </div>
        </form>
      ) : (
        <Link to="/login" state={{ from: location.pathname }} className="btn-secondary w-full">
          <LogIn className="size-4" aria-hidden="true" />
          Log in to comment
        </Link>
      )}
    </section>
  )
}
