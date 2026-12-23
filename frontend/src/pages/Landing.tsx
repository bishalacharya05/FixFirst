import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight, BellRing, Camera, CircleCheck, ClipboardList, CopyCheck, HardHat, ImageUp, LayoutDashboard, Map as MapIcon,
  MapPin, MapPinned, Search, ShieldCheck, Sparkles, ThumbsUp, TriangleAlert, Users, Wrench, Zap,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet'
import { Link, Navigate, useNavigate } from 'react-router'
import { api } from '../api/client'
import type { Category, PublicStats, ReportPage, ReportSummary, Status } from '../api/types'
import { homeFor, useAuth } from '../auth/useAuth'
import { CategoryTag, StatusBadge } from '../components/Badges'
import { LocateControl } from '../components/LocateControl'
import { ErrorState } from '../components/States'
import { CategoryIcon } from '../components/ui'
import { CATEGORIES, categoryLabel, cldResize, STATUSES, timeAgo } from '../lib/labels'
import { iconFor, KATHMANDU, OSM_ATTRIBUTION, OSM_TILES } from '../lib/map'

/* ------------------------------------------------------------------ */
/* Building blocks                                                     */
/* ------------------------------------------------------------------ */

function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>
}

function SectionHead({ eyebrow, title, children, action }: { eyebrow: string; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <p className="text-sm font-semibold text-brand-600">{eyebrow}</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight text-balance text-slate-900 sm:text-4xl">{title}</h2>
        {children && <p className="mt-3 text-base text-pretty text-slate-500 sm:text-lg">{children}</p>}
      </div>
      {action}
    </div>
  )
}

/**
 * The main call to action, depending on who is looking. Only residents (and visitors, who sign up
 * first) can report; admins and field workers get their panel instead, shown once in the hero
 * (the navbar links to it too), and the reporting sections are hidden for them.
 */
function useCtas(): { primary: { to: string; label: string; icon: LucideIcon }; canReport: boolean } {
  const { user } = useAuth()
  if (!user) return { primary: { to: '/register', label: 'Report an issue', icon: Camera }, canReport: true }
  if (user.role === 'admin') return { primary: { to: '/admin', label: 'Open the admin panel', icon: LayoutDashboard }, canReport: false }
  if (user.role === 'worker') return { primary: { to: '/worker', label: 'Open my jobs', icon: HardHat }, canReport: false }
  return { primary: { to: '/reports/new', label: 'Report an issue', icon: Camera }, canReport: true }
}

/** Icon colours for each issue type (icon container + icon). */
const CATEGORY_TONE: Record<Category, string> = {
  pothole: 'bg-orange-50 text-orange-600 ring-orange-100',
  streetlight: 'bg-amber-50 text-amber-600 ring-amber-100',
  water_leak: 'bg-sky-50 text-sky-600 ring-sky-100',
  garbage: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  drainage: 'bg-stone-100 text-stone-600 ring-stone-200',
  waterlogging: 'bg-cyan-50 text-cyan-600 ring-cyan-100',
  footpath: 'bg-rose-50 text-rose-600 ring-rose-100',
  electric_wire: 'bg-yellow-50 text-yellow-700 ring-yellow-100',
  traffic_signal: 'bg-red-50 text-red-600 ring-red-100',
  fallen_tree: 'bg-lime-50 text-lime-700 ring-lime-100',
  other: 'bg-violet-50 text-violet-600 ring-violet-100',
}

/* ------------------------------------------------------------------ */
/* Hero map: real reports on a real Kathmandu street map               */
/* ------------------------------------------------------------------ */

function useHeroReports() {
  return useQuery({
    queryKey: ['reports', 'landing-map'],
    queryFn: () => api<ReportPage>('/api/reports?limit=100&sort=newest'),
  })
}

/** A small floating card on the map with one piece of recent activity. */
function ActivityCard({ icon: Icon, tone, label, report }: { icon: LucideIcon; tone: string; label: string; report: ReportSummary }) {
  return (
    <Link to={`/reports/${report.id}`}
      className="flex w-64 items-start gap-3 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg shadow-slate-900/5 backdrop-blur transition hover:border-slate-300">
      <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${tone}`}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-medium text-slate-500">{label} · {timeAgo(report.created_at)}</span>
        <span className="mt-0.5 block truncate text-sm font-semibold text-slate-900">{report.title}</span>
      </span>
    </Link>
  )
}

function HeroMap() {
  const q = useHeroReports()
  const [hidden, setHidden] = useState<Set<Status>>(new Set())
  const items = useMemo(() => q.data?.items ?? [], [q.data])
  const shown = items.filter((r) => !hidden.has(r.status))
  const latestFixed = items.find((r) => r.status === 'fixed')
  const latestOpen = items.find((r) => r.status !== 'fixed')

  function toggle(s: Status) {
    setHidden((cur) => {
      const next = new Set(cur)
      if (next.has(s)) next.delete(s)
      else next.add(s)
      return next
    })
  }

  return (
    <div className="relative">
      <div className="relative h-[22rem] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 sm:h-[28rem] lg:h-[32rem]">
        {/* Page scrolling stays normal: zoom with the buttons or pinch. */}
        <MapContainer center={KATHMANDU} zoom={13} scrollWheelZoom={false} className="size-full">
          <TileLayer url={OSM_TILES} attribution={OSM_ATTRIBUTION} maxZoom={19} />
          <LocateControl />
          {shown.map((r) => (
            <Marker key={r.id} position={[r.latitude, r.longitude]} icon={iconFor(r.status, r.category)} title={r.title}>
              <Popup>
                <div className="w-56 space-y-2">
                  {r.thumbnail_url && <img src={cldResize(r.thumbnail_url, 400, 240)} alt="" className="h-28 w-full rounded-lg object-cover" />}
                  <p className="m-0! leading-snug font-semibold text-slate-900">{r.title}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={r.status} />
                    <CategoryTag category={r.category} />
                  </div>
                  <p className="m-0! flex items-center gap-1 text-xs text-slate-500">
                    <ThumbsUp className="size-3.5" aria-hidden="true" /> {r.supporter_count} supporting · {timeAgo(r.created_at)}
                  </p>
                  <Link to={`/reports/${r.id}`} className="link block text-sm">View details →</Link>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>

        {/* Recent activity (real reports) */}
        <div className="pointer-events-none absolute top-3 right-3 z-[500] hidden flex-col gap-2 sm:flex">
          {latestFixed && <div className="pointer-events-auto"><ActivityCard icon={CircleCheck} tone="bg-green-50 text-green-600" label="Recently fixed" report={latestFixed} /></div>}
          {latestOpen && <div className="pointer-events-auto"><ActivityCard icon={TriangleAlert} tone="bg-red-50 text-red-600" label="New report" report={latestOpen} /></div>}
        </div>

        {/* Status filters, which double as the colour key */}
        <div className="absolute inset-x-3 bottom-3 z-[500] flex flex-wrap gap-1.5" role="group" aria-label="Show reports by status">
          {STATUSES.map((s) => (
            <button key={s.value} type="button" aria-pressed={!hidden.has(s.value)} onClick={() => toggle(s.value)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white/95 px-2.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur transition hover:bg-white aria-[pressed=false]:text-slate-400 aria-[pressed=false]:line-through">
              <span className="size-2 rounded-full" style={{ background: s.color, opacity: hidden.has(s.value) ? 0.35 : 1 }} aria-hidden="true" />
              {s.label}
            </button>
          ))}
        </div>

        {q.isPending && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center">
            <span className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow">Loading reports…</span>
          </div>
        )}
        {q.isError && (
          <div className="absolute inset-x-0 top-3 z-[500] flex justify-center">
            <button type="button" onClick={() => void q.refetch()} className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-red-700 shadow">
              Couldn’t load reports. Try again
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Hero                                                                */
/* ------------------------------------------------------------------ */

function Hero() {
  const { primary } = useCtas()
  return (
    <section className="relative overflow-hidden border-b border-slate-200 bg-white pt-[4.75rem] sm:pt-[5.5rem]">
      {/* Top padding = height of the floating nav, which overlaps the hero. */}
      {/* Soft background: a faint grid fading out, and one blue glow */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#e2e8f0_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f0_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_at_top_left,black_10%,transparent_65%)] opacity-60" />
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 -right-24 size-[36rem] rounded-full bg-brand-100/60 blur-3xl" />

      <Container className="relative grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-sm font-medium text-slate-600 shadow-xs">
            <span className="relative flex size-2"><span className="absolute inset-0 rounded-full bg-green-500 motion-safe:animate-ping opacity-60" /><span className="relative size-2 rounded-full bg-green-500" /></span>
            Community-powered · Kathmandu
          </span>
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-balance text-slate-900 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.05]">
            <span className="text-brand-600">Better streets</span> start with you.
          </h1>
          <p className="mt-5 max-w-lg text-lg text-pretty text-slate-500">
            Report public issues, track repairs, and help build a better community together.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link to={primary.to} className="btn-primary min-h-12 rounded-lg px-6 text-base">
              <primary.icon className="size-5" aria-hidden="true" /> {primary.label}
            </Link>
            <Link to="/feed?view=map" className="btn-secondary min-h-12 rounded-lg px-6 text-base">
              <MapIcon className="size-5" aria-hidden="true" /> Explore map
            </Link>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-500">
            {['Free and public', 'Report in under a minute', 'Every fix comes with a photo'].map((t) => (
              <li key={t} className="inline-flex items-center gap-1.5">
                <CircleCheck className="size-4 text-green-600" aria-hidden="true" /> {t}
              </li>
            ))}
          </ul>
        </div>
        <HeroMap />
      </Container>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Community impact (real numbers from GET /api/stats)                 */
/* ------------------------------------------------------------------ */

function ImpactStats() {
  const q = useQuery({ queryKey: ['stats', 'public'], queryFn: () => api<PublicStats>('/api/stats') })
  const cards: { icon: LucideIcon; tone: string; label: string; value?: number }[] = [
    { icon: ClipboardList, tone: 'bg-brand-50 text-brand-600', label: 'Total reports', value: q.data?.total_reports },
    { icon: CircleCheck, tone: 'bg-green-50 text-green-600', label: 'Issues resolved', value: q.data?.fixed },
    { icon: HardHat, tone: 'bg-amber-50 text-amber-600', label: 'Issues in progress', value: q.data?.in_progress },
    { icon: Users, tone: 'bg-violet-50 text-violet-600', label: 'Active citizens', value: q.data?.active_citizens },
  ]
  return (
    <section aria-labelledby="impact-title" className="py-14 sm:py-16">
      <Container>
        <h2 id="impact-title" className="sr-only">Community impact</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {cards.map((c) => (
            <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
              <span className={`flex size-10 items-center justify-center rounded-xl ${c.tone}`}>
                <c.icon className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-4 text-3xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-4xl">
                {q.isPending ? <span className="inline-block h-9 w-16 animate-pulse rounded-md bg-slate-100 align-middle" aria-label="Loading" /> : (c.value ?? '–')}
              </p>
              <p className="mt-1 text-sm font-medium text-slate-500">{c.label}</p>
            </div>
          ))}
        </div>
        {q.isError && <p className="mt-3 text-sm text-slate-500">Live numbers are unavailable right now.</p>}
      </Container>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Report an issue: pick a type and place, then the full report form   */
/* ------------------------------------------------------------------ */

function QuickReport() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { canReport } = useCtas()
  const [category, setCategory] = useState<Category | null>(null)
  const [address, setAddress] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    const qs = new URLSearchParams()
    if (category) qs.set('category', category)
    if (address.trim()) qs.set('address', address.trim())
    // Visitors sign up first; the report form keeps the choices.
    navigate(`/reports/new${qs.size ? `?${qs}` : ''}`)
  }

  if (!canReport) return null

  return (
    <section id="report" className="pb-16 sm:pb-24">
      <Container>
        <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">Report an issue</h2>
              <p className="mt-1 text-slate-500">Pick what you saw and where. You’ll add a photo and the exact pin next.</p>
            </div>
          </div>

          <fieldset className="mt-6">
            <legend className="mb-3 text-sm font-semibold text-slate-700">What’s the issue?</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {CATEGORIES.map((c) => {
                const selected = category === c.value
                return (
                  <button key={c.value} type="button" aria-pressed={selected}
                    onClick={() => setCategory((cur) => (cur === c.value ? null : c.value))}
                    className={`group flex flex-col items-start gap-3 rounded-xl border p-4 text-left transition duration-150 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
                      selected ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}>
                    <span className={`flex size-11 items-center justify-center rounded-xl ring-1 ${CATEGORY_TONE[c.value]}`}>
                      <CategoryIcon category={c.value} className="size-5" />
                    </span>
                    <span className={`text-sm font-semibold ${selected ? 'text-brand-800' : 'text-slate-800'}`}>{c.label}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-end">
            <div className="flex-1">
              <label htmlFor="quick-address" className="label">Where is it?</label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input id="quick-address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200}
                  placeholder="Street or landmark, e.g. near Baneshwor bus stop"
                  className="block min-h-12 w-full rounded-lg border border-slate-200 bg-white pr-4 pl-10 text-base text-slate-900 transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 focus:outline-none sm:text-sm" />
              </div>
            </div>
            <button type="submit" className="btn-primary min-h-12 rounded-lg px-6 text-base">
              Continue <ArrowRight className="size-4.5" aria-hidden="true" />
            </button>
          </div>
          {!user && <p className="mt-3 text-xs text-slate-500">You’ll be asked to sign in or create a free account first.</p>}
        </form>
      </Container>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* How it works                                                        */
/* ------------------------------------------------------------------ */

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Camera, title: 'Report an issue', text: 'Citizens report a public problem with a location and photo.' },
  { icon: ShieldCheck, title: 'Community verification', text: 'Neighbours support and verify reported issues.' },
  { icon: Wrench, title: 'Track resolution', text: 'Follow the progress until the issue is resolved.' },
]

function HowItWorks() {
  return (
    <section id="how-it-works" className="border-y border-slate-200 bg-white py-16 sm:py-24">
      <Container>
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold text-brand-600">How it works</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-balance text-slate-900 sm:text-4xl">From a photo to a fixed street</h2>
        </div>
        <ol className="relative mt-14 grid gap-6 md:grid-cols-3 md:gap-8">
          {/* Connecting line behind the step numbers */}
          <span aria-hidden="true" className="absolute top-7 right-[16.66%] left-[16.66%] hidden border-t-2 border-dashed border-slate-200 md:block" />
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs">
              <span className="relative flex size-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-md shadow-brand-600/20">
                <s.icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
                <span className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-900">{i + 1}</span>
              </span>
              <h3 className="mt-5 text-lg font-semibold text-slate-900">{s.title}</h3>
              <p className="mt-2 text-sm text-slate-500">{s.text}</p>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Recent reports (real data)                                          */
/* ------------------------------------------------------------------ */

function ReportCard({ r }: { r: ReportSummary }) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-900/5">
      <Link to={`/reports/${r.id}`} className="relative block aspect-[16/10] overflow-hidden bg-slate-100" tabIndex={-1} aria-hidden="true">
        {r.thumbnail_url ? (
          <img src={cldResize(r.thumbnail_url, 640, 400)} alt="" loading="lazy" className="size-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        ) : (
          <span className={`flex size-full items-center justify-center ${CATEGORY_TONE[r.category]}`}>
            <CategoryIcon category={r.category} className="size-10" />
          </span>
        )}
        <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-md bg-white/95 px-2 py-1 text-xs font-semibold text-slate-700 shadow-sm">
          <CategoryIcon category={r.category} className="size-3.5" /> {categoryLabel(r.category)}
        </span>
      </Link>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="line-clamp-2 font-semibold text-slate-900">
            <Link to={`/reports/${r.id}`} className="hover:text-brand-700">{r.title}</Link>
          </h3>
          <StatusBadge status={r.status} />
        </div>
        {r.address_hint && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-500">
            <MapPin className="size-4 shrink-0" aria-hidden="true" /> <span className="truncate">{r.address_hint}</span>
          </p>
        )}
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm">
          <span className="flex items-center gap-4 text-slate-500">
            <span className="inline-flex items-center gap-1.5"><ThumbsUp className="size-4" aria-hidden="true" /> {r.supporter_count}</span>
            <time dateTime={r.created_at} title={new Date(r.created_at).toLocaleString()}>{timeAgo(r.created_at)}</time>
          </span>
          <Link to={`/reports/${r.id}`} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-700">
            View details <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  )
}

function RecentReports() {
  const { primary, canReport } = useCtas()
  const q = useQuery({
    queryKey: ['reports', 'landing-recent'],
    queryFn: () => api<ReportPage>('/api/reports?limit=6&sort=newest'),
  })
  const items = q.data?.items ?? []
  return (
    <section id="recent" className="py-16 sm:py-24">
      <Container>
        <SectionHead eyebrow="Recent reports" title="What neighbours are reporting"
          action={
            <Link to="/feed" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700">
              View all reports <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          }>
          Real reports from the community, newest first.
        </SectionHead>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {q.isPending && [0, 1, 2].map((i) => <div key={i} className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />)}
          {items.map((r) => <ReportCard key={r.id} r={r} />)}
        </div>
        {q.isError && <div className="mt-6"><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></div>}
        {q.isSuccess && items.length === 0 && (
          <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-slate-200 bg-white p-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Search className="size-6" aria-hidden="true" /></span>
            <h3 className="font-semibold text-slate-900">No reports yet</h3>
            <p className="max-w-sm text-sm text-slate-500">{canReport ? 'Seen something broken nearby? Be the first to report it.' : 'New reports from residents will appear here.'}</p>
            {canReport && <Link to={primary.to} className="btn-primary mt-2 rounded-lg">{primary.label}</Link>}
          </div>
        )}
      </Container>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Why FixFirst                                                        */
/* ------------------------------------------------------------------ */

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Sparkles, title: 'Photo-first, with AI help', text: 'AI suggests a title, category and severity from your photo. You can edit everything.' },
  { icon: CopyCheck, title: 'No duplicate reports', text: 'Same kind of problem within 100 metres? You’re offered the existing report to support instead.' },
  { icon: Zap, title: 'A priority you can read', text: 'Severity, neighbour support and days waiting add up to one score, shown on every report.' },
  { icon: ImageUp, title: 'Proof of every fix', text: 'A job can’t be closed without a completion photo, so “fixed” really means fixed.' },
  { icon: MapPinned, title: 'Map and feed', text: 'Scroll reports like a feed, or switch to the map to see what’s broken near you.' },
  { icon: BellRing, title: 'Open and public', text: 'Status history, comments and official replies are visible to everyone.' },
]

function Features() {
  return (
    <section id="features" className="border-t border-slate-200 bg-white py-16 sm:py-24">
      <Container>
        <SectionHead eyebrow="Why FixFirst" title="Built so the right problems get fixed first" />
        <div className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="flex gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <f.icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-1 text-sm text-slate-500">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Final call to action and footer                                     */
/* ------------------------------------------------------------------ */

function FinalCta() {
  const { primary, canReport } = useCtas()
  if (!canReport) return null
  return (
    <section className="py-16 sm:py-20">
      <Container>
        <div className="relative overflow-hidden rounded-2xl bg-brand-600 px-6 py-12 text-center sm:px-12 sm:py-16">
          <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-white/10 blur-2xl" />
          <h2 className="relative text-3xl font-bold tracking-tight text-balance text-white sm:text-4xl">Seen something broken today?</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-brand-100">
            It takes less than a minute to report, and every neighbour who supports it moves it up the list.
          </p>
          <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to={primary.to} className="btn min-h-12 rounded-lg bg-white px-6 text-base text-brand-700 shadow-sm hover:bg-brand-50">
              <primary.icon className="size-5" aria-hidden="true" /> {primary.label}
            </Link>
            <Link to="/feed" className="btn min-h-12 rounded-lg px-6 text-base text-white ring-1 ring-white/40 ring-inset hover:bg-white/10">
              Browse reports
            </Link>
          </div>
        </div>
      </Container>
    </section>
  )
}

function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white py-10">
      <Container className="flex flex-col items-center justify-between gap-4 text-center text-sm text-slate-500 sm:flex-row sm:text-left">
        <div className="flex items-center gap-2.5">
          <img src="/favicon.svg" alt="" className="size-7" />
          <span className="font-bold text-slate-900">FixFirst</span>
        </div>
        <p className="max-w-md">Community repairs, reported by neighbours and fixed with proof.</p>
        <nav className="flex gap-5" aria-label="Footer">
          <Link to="/feed" className="hover:text-slate-900">Reports</Link>
          <Link to="/feed?view=map" className="hover:text-slate-900">Map</Link>
          <a href="#how-it-works" className="hover:text-slate-900">How it works</a>
        </nav>
      </Container>
    </footer>
  )
}

export function LandingPage() {
  const { user } = useAuth()
  // The landing page is for visitors and residents; admins and field workers go straight to their panel.
  if (user && user.role !== 'resident') return <Navigate to={homeFor(user)} replace />
  return (
    <>
      <Hero />
      <ImpactStats />
      <QuickReport />
      <HowItWorks />
      <RecentReports />
      <Features />
      <FinalCta />
      <Footer />
    </>
  )
}
