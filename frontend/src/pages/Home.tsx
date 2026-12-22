import { useQuery } from '@tanstack/react-query'
import { Camera, CircleCheck, HardHat, ShieldCheck, ThumbsUp, Zap, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { api } from '../api/client'
import type { Category, ReportPage, SortBy, Status } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { FeedList } from '../components/FeedList'
import { FilterBar } from '../components/FilterBar'
import { ReportMap } from '../components/ReportMap'
import { Avatar, CategoryIcon } from '../components/ui'
import { useReportFilters, type ReportFilters } from '../lib/filters'
import { CATEGORIES, timeAgo } from '../lib/labels'

const OPEN: Status[] = ['reported', 'verified', 'in_progress']

/** "What problem did you see?" box at the top of the feed. Log in / sign up live only in the top bar. */
function Composer() {
  const { user } = useAuth()

  if (user && user.role !== 'resident') {
    const admin = user.role === 'admin'
    return (
      <div className="card flex items-center gap-4 p-4 sm:p-5">
        <span className="ink flex size-10 shrink-0 items-center justify-center rounded-2xl">
          {admin ? <ShieldCheck className="size-5" aria-hidden="true" /> : <HardHat className="size-5" aria-hidden="true" />}
        </span>
        <p className="text-sm text-slate-600">
          You're viewing the public feed as {admin ? 'an admin' : 'a field worker'}. Your comments here show as <strong>official</strong>.
        </p>
      </div>
    )
  }

  // Residents go straight to the form; visitors are asked to log in first, then land on the form.
  const to = user ? '/reports/new' : '/login'
  const state = user ? undefined : { from: '/reports/new' }
  return (
    <div className="card flex items-center gap-3 p-4">
      {user ? (
        <Avatar name={user.full_name} />
      ) : (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-field text-slate-400" aria-hidden="true">
          <Camera className="size-5" />
        </span>
      )}
      <Link to={to} state={state}
        className="flex min-h-11 min-w-0 flex-1 items-center rounded-full bg-field px-4 text-slate-500 transition hover:bg-field-hover">
        <span className="truncate">
          {user ? `What problem did you see, ${user.full_name.split(' ')[0]}?` : 'Seen a pothole, broken light or leak? Report it'}
        </span>
      </Link>
      {user && (
        <Link to={to} aria-label="Report with a photo"
          className="hidden size-11 shrink-0 items-center justify-center rounded-full text-emerald-600 transition hover:bg-field sm:flex">
          <Camera className="size-5" aria-hidden="true" />
        </Link>
      )}
    </div>
  )
}

/** Category chips + status + sort, in one compact row above the feed. */
function FeedFilters({ filters, update }: { filters: ReportFilters; update: (p: Partial<ReportFilters>) => void }) {
  const one = filters.categories.length === 1 ? filters.categories[0] : null
  const statusValue = filters.statuses.length === 0 ? 'all' : filters.statuses.length === 3 && OPEN.every((s) => filters.statuses.includes(s)) ? 'open' : filters.statuses.length === 1 && filters.statuses[0] === 'fixed' ? 'fixed' : 'custom'
  return (
    <div className="space-y-3">
      <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Category">
        <button className="chip-canvas shrink-0" aria-pressed={filters.categories.length === 0} onClick={() => update({ categories: [] })}>All</button>
        {CATEGORIES.map((c) => (
          <button key={c.value} className="chip-canvas shrink-0" aria-pressed={one === c.value}
            onClick={() => update({ categories: one === c.value ? [] : [c.value as Category] })}>
            <CategoryIcon category={c.value} />
            {c.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select aria-label="Status" className="input min-h-9 w-auto rounded-full bg-white py-0 pr-8 text-sm" value={statusValue}
          onChange={(e) => update({ statuses: e.target.value === 'open' ? OPEN : e.target.value === 'fixed' ? ['fixed'] : [] })}>
          <option value="all">All statuses</option>
          <option value="open">Not fixed yet</option>
          <option value="fixed">Fixed</option>
          {statusValue === 'custom' && <option value="custom">Custom</option>}
        </select>
        <select aria-label="Sort" className="input min-h-9 w-auto rounded-full bg-white py-0 pr-8 text-sm" value={filters.sort}
          onChange={(e) => update({ sort: e.target.value as SortBy })}>
          <option value="newest">Newest first</option>
          <option value="priority">Most urgent</option>
          <option value="supporters">Most supported</option>
          <option value="severity">Most severe</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>
    </div>
  )
}

function RightRail() {
  const urgent = useQuery({
    queryKey: ['reports', 'urgent'],
    queryFn: () => api<ReportPage>(`/api/reports?sort=priority&limit=5&${OPEN.map((s) => `status=${s}`).join('&')}`),
  })
  const steps: [LucideIcon, string, string][] = [
    [Camera, 'Post it', 'A photo and a pin on the map.'],
    [ThumbsUp, 'Others support it', 'More support means a higher priority.'],
    [ShieldCheck, 'An admin checks it', 'Then assigns a field crew.'],
    [CircleCheck, 'Fixed, with proof', 'The crew posts a photo of the repair.'],
  ]
  return (
    <aside className="sticky top-20 space-y-4">
      {!!urgent.data?.items.length && (
      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <Zap className="size-4 text-amber-500" fill="currentColor" aria-hidden="true" /> Most urgent
        </h2>
        <ol className="mt-3 space-y-1">
          {urgent.data?.items.map((r) => (
            <li key={r.id}>
              <Link to={`/reports/${r.id}`} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-field">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-field text-slate-600">
                  <CategoryIcon category={r.category} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{r.title}</span>
                  <span className="block text-xs text-slate-500">{r.supporter_count} supporters · {timeAgo(r.created_at)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
      )}
      <section className="card p-5">
        <h2 className="font-semibold">How it works</h2>
        <ol className="mt-3 space-y-3">
          {steps.map(([Icon, title, text], i) => (
            <li key={title} className="flex gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-field text-slate-600">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="text-sm">
                <span className="block font-medium text-slate-900">{i + 1}. {title}</span>
                <span className="text-slate-500">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>
      <p className="px-2 text-xs text-slate-400">
        Map data © OpenStreetMap contributors.
      </p>
    </aside>
  )
}

export function HomePage() {
  const { filters, update } = useReportFilters()
  const clear = () => update({ categories: [], statuses: [], minSeverity: 1 })

  if (filters.view === 'map') {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Map of reported problems</h1>
          <p className="text-slate-500">Move the map to see problems in that area. Tap a pin for details.</p>
        </div>
        <FilterBar filters={filters} update={update} showSort={false} />
        <ReportMap filters={filters} />
      </div>
    )
  }

  return (
    <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="mx-auto w-full max-w-[42rem] space-y-4">
        <Composer />
        <FeedFilters filters={filters} update={update} />
        <FeedList filters={filters} onClear={clear} />
      </div>
      <div className="hidden lg:block">
        <RightRail />
      </div>
    </div>
  )
}
