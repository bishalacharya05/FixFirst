import { Check, Link2, MapPin, MessageCircle, ThumbsUp } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { Photo, ReportSummary } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { cldResize, timeAgo } from '../lib/labels'
import { useSupport } from '../lib/useSupport'
import { CategoryTag, SeverityMeter, StatusBadge } from './Badges'
import { PriorityPill } from './charts/PriorityBreakdown'
import { Avatar } from './ui'

function ActionButton({ onClick, active, disabled, children, label }: {
  onClick: () => void
  active?: boolean
  disabled?: boolean
  children: React.ReactNode
  label?: string
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={active} aria-label={label}
      className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition hover:bg-field disabled:opacity-60 ${active ? 'text-brand-700' : 'text-slate-600'}`}>
      {children}
    </button>
  )
}

/**
 * A report shown like a social post: who, when, where, photo, and Support / Comment / Share.
 * `full` is the version on the report's own page: whole text, every photo.
 */
export function FeedPost({ report, full = false, photos }: { report: ReportSummary; full?: boolean; photos?: Photo[] }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const support = useSupport(report.id)
  const [copied, setCopied] = useState(false)
  const href = `/reports/${report.id}`
  const isMine = user?.id === report.reporter.id
  // Only residents support, and not their own report (they already follow it)
  const canSupport = report.status !== 'fixed' && (!user || (user.role === 'resident' && !isMine))

  function onSupport() {
    if (!user) return navigate('/login', { state: { from: full ? href : '/feed' } })
    support.mutate(!report.viewer_supports)
  }

  function onComment() {
    if (!full) return navigate(`${href}#comments`)
    const box = document.getElementById(`comment-${report.id}`)
    if (box) {
      box.scrollIntoView({ behavior: 'smooth', block: 'center' })
      box.focus({ preventScroll: true })
    } else document.getElementById('comments')?.scrollIntoView({ behavior: 'smooth' })
  }

  const pics: { id: number; url: string }[] = photos ?? (report.thumbnail_url ? [{ id: 0, url: report.thumbnail_url }] : [])

  async function onShare() {
    const url = `${window.location.origin}${href}`
    try {
      if (navigator.share) await navigator.share({ title: report.title, url })
      else {
        await navigator.clipboard.writeText(url)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    } catch {
      /* the user closed the share sheet */
    }
  }

  return (
    <article className="overflow-hidden rounded-3xl bg-white">
      {/* Who and where */}
      <header className="flex items-start gap-3 px-4 pt-4 sm:px-5">
        <Avatar name={report.reporter.full_name} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900">{report.reporter.full_name}</p>
          <p className="flex min-w-0 items-center gap-1 text-xs text-slate-500">
            <Link to={href} className="shrink-0 hover:underline">{timeAgo(report.created_at)}</Link>
            {report.address_hint && (
              <>
                <span aria-hidden="true">·</span>
                <MapPin className="size-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{report.address_hint}</span>
              </>
            )}
          </p>
        </div>
        <StatusBadge status={report.status} />
      </header>

      {/* What */}
      <div className="px-4 pt-3 pb-3 sm:px-5">
        {full ? (
          <h1 className="text-xl leading-snug font-semibold tracking-tight text-slate-900 sm:text-2xl">{report.title}</h1>
        ) : (
          <Link to={href} className="block text-[1.0625rem] leading-snug font-semibold tracking-tight text-slate-900 hover:text-brand-700">
            {report.title}
          </Link>
        )}
        {report.description && (
          <p className={`mt-1 whitespace-pre-line text-[0.9375rem] text-slate-700 ${full ? '' : 'line-clamp-3'}`}>{report.description}</p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <CategoryTag category={report.category} />
          <SeverityMeter severity={report.severity} />
          <PriorityPill priority={report.priority} />
        </div>
      </div>

      {pics.map((p) =>
        full ? (
          <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="flex justify-center bg-slate-900" title="Open the full-size photo">
            <img src={cldResize(p.url, 1400)} alt={`Photo: ${report.title}`} className="mx-auto max-h-[28rem] w-auto max-w-full object-contain" />
          </a>
        ) : (
          <Link key={p.id} to={href} className="group block overflow-hidden bg-field">
            <img src={cldResize(p.url, 1000)} alt={`Photo: ${report.title}`} loading="lazy" className="aspect-[16/10] w-full object-cover transition duration-300 group-hover:scale-[1.02]" />
          </Link>
        ),
      )}

      {/* Counts */}
      <div className="flex items-center justify-between px-4 py-2.5 text-sm text-slate-500 sm:px-5">
        <span className="inline-flex items-center gap-1.5">
          {report.supporter_count > 0 && (
            <span className="flex size-5 items-center justify-center rounded-full bg-brand-600 text-white" aria-hidden="true">
              <ThumbsUp className="size-3" fill="currentColor" />
            </span>
          )}
          {report.supporter_count} supporter{report.supporter_count === 1 ? '' : 's'}
        </span>
        <button type="button" onClick={onComment} className="hover:underline">
          {report.comment_count} comment{report.comment_count === 1 ? '' : 's'}
        </button>
      </div>

      {/* Actions */}
      <div className="mx-4 flex gap-1 border-t border-slate-100 py-1 sm:mx-5">
        {canSupport && (
          <ActionButton onClick={onSupport} active={report.viewer_supports} disabled={support.isPending}>
            <ThumbsUp className="size-5" strokeWidth={1.75} fill={report.viewer_supports ? 'currentColor' : 'none'} aria-hidden="true" />
            {report.viewer_supports ? 'Supporting' : 'Support'}
          </ActionButton>
        )}
        <ActionButton onClick={onComment}>
          <MessageCircle className="size-5" strokeWidth={1.75} aria-hidden="true" />
          Comment
        </ActionButton>
        <ActionButton onClick={() => void onShare()}>
          {copied ? <Check className="size-5" aria-hidden="true" /> : <Link2 className="size-5" strokeWidth={1.75} aria-hidden="true" />}
          {copied ? 'Link copied' : 'Share'}
        </ActionButton>
      </div>
      {support.isError && <p className="px-5 pb-3 text-sm text-red-700">{support.error.message}</p>}
    </article>
  )
}
