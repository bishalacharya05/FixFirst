import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight, BellRing, Camera, CircleCheck, ClipboardCheck, CopyCheck, HardHat, ImageUp, LayoutDashboard,
  ListChecks, MapPinned, MessageCircle, Navigation, Send, ShieldCheck, Sparkles, ThumbsUp, TriangleAlert, Users, Zap,
  type LucideIcon,
} from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { api } from '../api/client'
import type { Category, ReportPage, Status } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { CategoryTag, StatusBadge } from '../components/Badges'
import { CategoryIcon, FeaturedIcon } from '../components/ui'
import { CATEGORIES, categoryEmoji, categoryLabel, cldResize, STATUSES, statusInfo, timeAgo } from '../lib/labels'

const OPEN: Status[] = ['reported', 'verified', 'in_progress']

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

function Section({ id, children, className = '' }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={`bg-canvas px-4 py-16 sm:py-24 ${className}`}>
      <div className="mx-auto max-w-6xl">{children}</div>
    </section>
  )
}

function SectionHead({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-semibold text-brand-700">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance text-slate-900 sm:text-4xl">{title}</h2>
      {children && <p className="mt-4 text-base text-pretty text-slate-600 sm:text-lg">{children}</p>}
    </div>
  )
}

/** Primary and secondary calls to action, depending on who is looking. */
function useCtas() {
  const { user } = useAuth()
  if (!user) return { primary: { to: '/register', label: 'Report a problem' }, secondary: { to: '/feed', label: 'See what neighbours reported' } }
  if (user.role === 'admin') return { primary: { to: '/admin', label: 'Open the admin panel' }, secondary: { to: '/feed', label: 'Open the feed' } }
  if (user.role === 'worker') return { primary: { to: '/worker', label: 'Open my jobs' }, secondary: { to: '/feed', label: 'Open the feed' } }
  return { primary: { to: '/reports/new', label: 'Report a problem' }, secondary: { to: '/feed', label: 'Open the feed' } }
}

/* ------------------------------------------------------------------ */
/* Hero                                                                */
/* ------------------------------------------------------------------ */

type ExamplePin = {
  x: number
  y: number
  status: Status
  category: Category
  title: string
  place: string
  support: number
  note: string
  main?: boolean
}

/** Example reports on the hero map (illustration only). x/y are in the map's 400×330 drawing. */
const EXAMPLE_PINS: ExamplePin[] = [
  { x: 106, y: 146, status: 'reported', category: 'streetlight', title: 'Streetlight out for a week', place: 'New Baneshwor', support: 6, note: 'Waiting for a check' },
  { x: 62, y: 214, status: 'reported', category: 'garbage', title: 'Garbage not collected for 4 days', place: 'Old Baneshwor', support: 3, note: 'Waiting for a check' },
  { x: 254, y: 248, status: 'verified', category: 'water_leak', title: 'Water pipe leaking onto the road', place: 'Thapathali', support: 9, note: 'Crew being assigned' },
  { x: 86, y: 262, status: 'fixed', category: 'pothole', title: 'Pothole filled near the school', place: 'Thapathali Rd', support: 11, note: 'Proof photo added' },
  { x: 330, y: 300, status: 'fixed', category: 'streetlight', title: 'Streetlight repaired', place: 'Kupondole', support: 5, note: 'Proof photo added' },
  { x: 215, y: 150, status: 'in_progress', category: 'pothole', title: 'Deep pothole by the bus stop', place: 'Baneshwor', support: 14, note: 'Crew on the way', main: true },
]

/** A pin like the ones on the Map page (status colour + category icon), with an info card on hover or tap. */
function MapPinButton({ pin }: { pin: ExamplePin }) {
  const color = statusInfo(pin.status).color
  const w = pin.main ? 40 : 32
  const h = pin.main ? 52 : 42
  // Cards open below pins in the top half of the map, above pins in the bottom half, and stay inside the edges.
  const below = pin.y < 170
  const align = pin.x < 120 ? 'left-0' : pin.x > 300 ? 'right-0' : 'left-1/2 -translate-x-1/2'
  return (
    <div className="group absolute -translate-x-1/2 -translate-y-full hover:z-30 focus-within:z-30"
      style={{ left: `${(pin.x / 400) * 100}%`, top: `${(pin.y / 330) * 100}%` }}>
      <button type="button" className="relative block cursor-pointer rounded-full transition group-hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-400"
        style={{ width: w, height: h }} aria-label={`Example report: ${pin.title} (${statusInfo(pin.status).label})`}>
        {pin.main && (
          <span className="absolute left-1/2 size-14 -translate-x-1/2 -translate-y-1/2 rounded-full motion-safe:animate-ping"
            style={{ top: h * 0.37, background: `${color}55` }} aria-hidden="true" />
        )}
        <svg width={w} height={h} viewBox="0 0 32 42" className="relative drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" aria-hidden="true">
          <path d="M16 0C7.2 0 0 7 0 15.6 0 27.3 16 42 16 42s16-14.7 16-26.4C32 7 24.8 0 16 0z" fill={color} stroke="white" strokeWidth="2" />
        </svg>
        <span className="absolute inset-x-0 text-center leading-none" style={{ top: h * 0.17, fontSize: pin.main ? 19 : 15 }} aria-hidden="true">
          {categoryEmoji(pin.category)}
        </span>
      </button>

      <div role="tooltip"
        className={`pointer-events-none absolute ${align} ${below ? 'top-full mt-2' : 'bottom-full mb-2'} w-60 rounded-2xl bg-white p-3 text-left opacity-0 shadow-xl ring-1 ring-black/5 transition duration-150 group-hover:opacity-100 group-focus-within:opacity-100`}>
        <div className="flex items-center justify-between gap-2">
          <CategoryTag category={pin.category} />
          <StatusBadge status={pin.status} />
        </div>
        <p className="mt-2 text-sm leading-snug font-semibold text-slate-900">{pin.title}</p>
        <p className="mt-1 text-xs text-slate-500">{pin.place}</p>
        <div className="mt-2.5 flex items-start justify-between gap-3 border-t border-slate-100 pt-2 text-xs">
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-slate-500"><ThumbsUp className="size-3.5" aria-hidden="true" /> {pin.support} support</span>
          <span className="text-right font-medium text-slate-700">{pin.note}</span>
        </div>
      </div>
    </div>
  )
}

/** A floating glass card on the hero map. */
function MapNote({ icon: Icon, color, title, children, className }: { icon: LucideIcon; color: string; title: string; children: ReactNode; className: string }) {
  return (
    <div aria-hidden="true" className={`absolute z-10 hidden w-48 rounded-xl bg-navy-900/85 p-3 shadow-xl ring-1 ring-white/10 backdrop-blur sm:block ${className}`}>
      <p className="flex items-center gap-2 text-sm font-semibold text-white">
        <Icon className="size-4" style={{ color }} aria-hidden="true" /> {title}
      </p>
      <p className="mt-1 text-xs leading-snug text-slate-400">{children}</p>
    </div>
  )
}

/** An illustration of the product: reports on a night-mode neighbourhood map and a crew on its way to one. */
function HeroArt() {
  const road = (d: string, w: number) => (
    <g>
      <path d={d} stroke="#0b1322" strokeWidth={w + 4} fill="none" strokeLinecap="round" />
      <path d={d} stroke="#2a3a57" strokeWidth={w} fill="none" strokeLinecap="round" />
    </g>
  )
  const blocks: [number, number, number, number][] = [
    [18, 88, 98, 42], [162, 92, 118, 38], [318, 88, 72, 44],
    [18, 172, 100, 64], [318, 176, 72, 58],
    [18, 272, 100, 50], [162, 270, 118, 52], [318, 274, 72, 48],
  ]
  return (
    <div className="relative mx-auto w-full max-w-lg lg:max-w-none">
      <div className="relative aspect-[40/33] overflow-hidden rounded-2xl bg-[#111b2d] shadow-2xl shadow-black/40 ring-1 ring-white/10">
        <svg viewBox="0 0 400 330" className="absolute inset-0 size-full" aria-hidden="true">
          {/* Street grid inside the blocks */}
          <defs>
            <pattern id="grid" width="12" height="12" patternUnits="userSpaceOnUse">
              <path d="M12 0H0V12" fill="none" stroke="#1f2c44" strokeWidth="1" />
            </pattern>
          </defs>
          {blocks.map(([x, y, w, h], i) => (
            <g key={i}>
              <rect x={x} y={y} width={w} height={h} rx="6" fill="#18243a" />
              <rect x={x} y={y} width={w} height={h} rx="6" fill="url(#grid)" />
            </g>
          ))}
          {/* Park */}
          <rect x="162" y="176" width="118" height="58" rx="8" fill="#14302a" />
          {[[180, 192], [200, 214], [226, 196], [250, 218], [264, 190], [214, 190]].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="5" fill="#1b4237" />
          ))}
          {/* River */}
          <path d="M-10 52 C 80 34 150 84 232 64 S 360 26 410 44" stroke="#15304f" strokeWidth="16" fill="none" />
          <text x="150" y="58" fontSize="9" fill="#4d78a8" fontStyle="italic">Bagmati</text>
          {/* Roads */}
          {road('M-10 152 C 120 142 260 166 410 150', 14)}
          {road('M140 -10 C 135 100 150 220 140 340', 11)}
          {road('M300 -10 C 305 120 290 230 300 340', 10)}
          {road('M-10 254 C 140 264 260 244 410 258', 8)}
          <text x="22" y="141" fontSize="9" fontWeight="600" fill="#5d6f8f" letterSpacing=".5">BANESHWOR</text>
          <text x="22" y="249" fontSize="8" fill="#56688a">Thapathali Rd</text>
          {/* Crew's route to the problem */}
          <path d="M332 214 L 299 206 L 300 157 L 226 152" stroke="#f5a524" strokeWidth="3" strokeDasharray="2 7" strokeLinecap="round" fill="none" />
        </svg>

        {/* Reports: hover or tap a pin for its details */}
        {EXAMPLE_PINS.map((p) => <MapPinButton key={p.title} pin={p} />)}

        {/* Crew on the way */}
        <span className="absolute flex -translate-x-1/2 -translate-y-1/2" style={{ left: '83%', top: '65%' }} aria-hidden="true">
          <span className="flex size-9 items-center justify-center rounded-full bg-accent-500 text-navy-950 shadow-lg ring-2 ring-navy-950">
            <HardHat className="size-4" />
          </span>
        </span>

        <MapNote icon={CircleCheck} color="#34d399" title="Recently fixed" className="top-3 right-3">
          Pothole filled near the school, with a proof photo
        </MapNote>
        <MapNote icon={TriangleAlert} color="#f87171" title="Needs attention" className="top-[5.5rem] right-3">
          Streetlight out for a week, 6 neighbours back it
        </MapNote>

        {/* Status key: the pin colours */}
        <div aria-hidden="true" className="absolute bottom-3 left-3 z-10 flex flex-wrap gap-x-3 gap-y-1 rounded-xl bg-navy-900/85 px-3 py-1.5 text-[0.6875rem] font-medium text-slate-300 ring-1 ring-white/10 backdrop-blur">
          {STATUSES.map((s) => (
            <span key={s.value} className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: s.color }} />{s.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

function useCount(qs: string) {
  return useQuery({
    queryKey: ['reports', 'count', qs],
    queryFn: () => api<ReportPage>(`/api/reports?limit=1&${qs}`),
    select: (d) => d.total,
  })
}

/** "What's the issue? Where is it?": starts the report form with both filled in. */
function QuickReport() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { primary } = useCtas()
  const [category, setCategory] = useState<Category | null>(null)
  const [address, setAddress] = useState('')
  const all = useCount('')
  const open = useCount(OPEN.map((s) => `status=${s}`).join('&'))
  const fixed = useCount('status=fixed')

  // Only residents file reports; officials get their own panel.
  const canReport = !user || user.role === 'resident'

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!canReport) return navigate(primary.to)
    const qs = new URLSearchParams()
    if (category) qs.set('category', category)
    if (address.trim()) qs.set('address', address.trim())
    navigate(`/reports/new${qs.size ? `?${qs}` : ''}`)
  }

  return (
    <div className="mt-8">
      <form onSubmit={submit} className="rounded-2xl bg-navy-850 p-4 ring-1 ring-white/10 sm:p-5">
        {canReport ? (
          <>
            <fieldset>
              <legend className="mb-2.5 text-sm font-semibold text-white">What's the issue?</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {CATEGORIES.map((c) => (
                  <button key={c.value} type="button" aria-pressed={category === c.value}
                    onClick={() => setCategory((cur) => (cur === c.value ? null : c.value))}
                    className="flex min-h-10 items-center gap-2 rounded-lg bg-navy-800 px-3 text-left text-sm text-slate-200 ring-1 ring-white/10 transition ring-inset hover:bg-navy-700 hover:text-white aria-pressed:bg-accent-500/15 aria-pressed:text-accent-300 aria-pressed:ring-accent-500">
                    <CategoryIcon category={c.value} className="size-4 shrink-0" />
                    <span className="truncate">{c.label}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            <label htmlFor="quick-address" className="mt-4 mb-2 block text-sm font-semibold text-white">Where is it?</label>
            <input id="quick-address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200}
              placeholder="Street or landmark, e.g. near Baneshwor bus stop"
              className="block min-h-11 w-full rounded-lg bg-navy-800 px-3.5 text-base text-white ring-1 ring-white/10 transition ring-inset placeholder:text-slate-500 focus:ring-2 focus:ring-accent-500 focus:outline-none sm:text-sm" />
            <p className="mt-1.5 text-xs text-slate-500">You'll add a photo and drop the exact pin on the next screen.</p>
          </>
        ) : (
          <p className="text-sm text-slate-300">You're signed in as {user.role === 'admin' ? 'an admin' : 'a field worker'}. Your work queue is one click away.</p>
        )}
        <button type="submit" className="btn-accent mt-4 min-h-12 w-full text-base">
          <Send className="size-4.5" aria-hidden="true" />
          {canReport ? 'Submit report & track it' : primary.label}
        </button>
      </form>

      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-navy-850/60 px-4 py-2.5 text-sm text-slate-400 ring-1 ring-white/5">
        <span className="inline-flex items-center gap-2 font-semibold text-white">
          <span className="relative flex size-2"><span className="absolute inset-0 rounded-full bg-emerald-400 motion-safe:animate-ping" /><span className="relative size-2 rounded-full bg-emerald-400" /></span>
          Live:
        </span>
        <span><span className="font-semibold text-slate-200 tabular-nums">{all.data ?? '–'}</span> reported</span>
        <span aria-hidden="true">·</span>
        <span><span className="font-semibold text-accent-400 tabular-nums">{open.data ?? '–'}</span> being handled</span>
        <span aria-hidden="true">·</span>
        <span><span className="font-semibold text-emerald-400 tabular-nums">{fixed.data ?? '–'}</span> fixed</span>
      </p>
    </div>
  )
}

function Hero() {
  return (
    <section className="relative overflow-hidden bg-navy-950 px-4 pt-10 pb-16 sm:pt-16 sm:pb-20">
      <div className="pointer-events-none absolute -top-48 -left-32 size-[40rem] rounded-full bg-brand-600/20 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-40 -bottom-56 size-[36rem] rounded-full bg-brand-500/10 blur-3xl" aria-hidden="true" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1fr_1.05fr] lg:gap-10">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-sm font-medium text-slate-300 ring-1 ring-white/10">
            <span className="size-2 rounded-full bg-accent-500" aria-hidden="true" />
            Community repairs for Kathmandu
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-balance text-white sm:text-[2.75rem] sm:leading-[1.1]">
            Report public problems.{' '}
            <span className="text-accent-400 sm:block">Watch your street improve.</span>
          </h1>
          <p className="mt-4 max-w-xl text-base text-pretty text-slate-400 sm:text-lg">
            From broken streetlights to potholes and overflowing garbage. Report it in under a minute, follow the repair live,
            and back the problems your neighbours care about.
          </p>
          <QuickReport />
        </div>
        <HeroArt />
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Live feed & status board                                            */
/* ------------------------------------------------------------------ */

const BOARD_TABS = [
  { key: 'priority', label: 'Most urgent', qs: 'sort=priority' },
  { key: 'supporters', label: 'Most supported', qs: 'sort=supporters' },
  { key: 'fixed', label: 'Recently fixed', qs: 'status=fixed&sort=newest' },
  { key: 'newest', label: 'Newest', qs: 'sort=newest' },
] as const

/** Status pill that stays readable on navy. */
function DarkStatus({ status }: { status: Status }) {
  const s = statusInfo(status)
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset"
      style={{ color: s.light, background: `${s.color}26`, ['--tw-ring-color' as string]: `${s.color}66` }}>
      <span className="size-1.5 rounded-full" style={{ background: s.light }} aria-hidden="true" />
      {s.label}
    </span>
  )
}

function FeedBoard() {
  const { primary } = useCtas()
  const [tab, setTab] = useState<(typeof BOARD_TABS)[number]['key']>('priority')
  const qs = BOARD_TABS.find((t) => t.key === tab)!.qs
  const { data, isPending } = useQuery({
    queryKey: ['reports', 'landing-board', qs],
    queryFn: () => api<ReportPage>(`/api/reports?limit=3&${qs}`),
  })
  const items = data?.items ?? []

  return (
    <section id="live" className="border-t border-white/5 bg-navy-900 px-4 py-14 sm:py-16">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-accent-400">Happening now</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">Live reporting feed & status board</h2>
          </div>
          <div role="tablist" aria-label="Sort reports" className="-mx-1 flex gap-1 overflow-x-auto px-1 text-sm">
            {BOARD_TABS.map((t) => (
              <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                className="min-h-9 shrink-0 rounded-lg px-3 font-medium whitespace-nowrap text-slate-400 transition hover:text-white aria-selected:bg-white/10 aria-selected:text-white">
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {isPending && [0, 1, 2].map((i) => <div key={i} className="h-80 animate-pulse rounded-2xl bg-navy-800" />)}
          {items.map((r) => (
            <Link key={r.id} to={`/reports/${r.id}`}
              className="group flex flex-col overflow-hidden rounded-2xl bg-navy-800 ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:ring-white/20 hover:shadow-xl hover:shadow-black/30">
              <div className="relative aspect-[16/10] overflow-hidden bg-navy-700">
                {r.thumbnail_url ? (
                  <img src={cldResize(r.thumbnail_url, 640, 400)} alt="" loading="lazy" className="size-full object-cover transition group-hover:scale-[1.03]" />
                ) : (
                  <div className="flex size-full items-center justify-center text-navy-500"><Camera className="size-10" aria-hidden="true" /></div>
                )}
                <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-md bg-navy-950/80 px-2 py-1 text-xs font-medium text-slate-200 backdrop-blur">
                  <CategoryIcon category={r.category} className="size-3.5" /> {categoryLabel(r.category)}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-3 p-4">
                <h3 className="line-clamp-2 font-semibold text-white">
                  {r.title}{r.address_hint && <span className="font-normal text-slate-400"> · {r.address_hint}</span>}
                </h3>
                <div><DarkStatus status={r.status} /></div>
                <p className="mt-auto flex items-center gap-4 border-t border-white/5 pt-3 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5"><Users className="size-3.5" aria-hidden="true" /> {r.supporter_count} supporting</span>
                  <span className="inline-flex items-center gap-1.5"><MessageCircle className="size-3.5" aria-hidden="true" /> {r.comment_count}</span>
                  <span className="ml-auto">{r.status === 'fixed' ? `Fixed · ${timeAgo(r.created_at)}` : timeAgo(r.created_at)}</span>
                </p>
              </div>
            </Link>
          ))}
          {!isPending && items.length < 3 && (
            <Link to={primary.to}
              className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-white/10 p-8 text-center transition hover:border-accent-500/50 hover:bg-white/5">
              <span className="flex size-12 items-center justify-center rounded-xl bg-accent-500/15 text-accent-400"><Camera className="size-6" aria-hidden="true" /></span>
              <h3 className="font-semibold text-white">Your report could be next</h3>
              <p className="text-sm text-slate-400">Seen something broken nearby? Post it in under a minute.</p>
            </Link>
          )}
        </div>

        <div className="mt-8 text-center">
          <Link to="/feed" className="btn text-white ring-1 ring-white/15 ring-inset hover:bg-white/10">
            Open the full feed <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Who it's for                                                        */
/* ------------------------------------------------------------------ */

const ROLES: { icon: LucideIcon; tone: 'brand' | 'violet' | 'amber'; who: string; title: string; points: string[] }[] = [
  {
    icon: Users, tone: 'brand', who: 'Residents', title: 'Report it and follow it',
    points: [
      'Post a photo and drop a pin, or use your location',
      'Support problems your neighbours already reported',
      'Comment if it is still broken, or confirm it is fixed',
      'Follow every report you care about in one place',
    ],
  },
  {
    icon: ShieldCheck, tone: 'violet', who: 'Admins', title: 'Decide what to fix first',
    points: [
      'One queue, ranked by a priority score you can explain',
      'Verify reports and merge duplicates in one click',
      'Assign the right field crew and see who is free',
      'Charts for status, category and time to fix',
    ],
  },
  {
    icon: HardHat, tone: 'amber', who: 'Field crews', title: 'Fix it and prove it',
    points: [
      'A simple list of the jobs assigned to you',
      'Directions straight to the pin on the map',
      'Mark a job fixed only with a completion photo',
      'Talk to residents in the comments as an official',
    ],
  },
]

function WhoItsFor() {
  return (
    <Section id="what-you-can-do">
      <SectionHead eyebrow="What you can do" title="One place for everyone who keeps a street working">
        Residents, officials and field crews each get a screen made for their part of the job.
      </SectionHead>
      <div className="mt-12 grid gap-5 md:grid-cols-3">
        {ROLES.map((r) => (
          <article key={r.who} className="card flex flex-col gap-5 shadow-xs ring-1 ring-slate-200/70">
            <div className="flex items-center gap-3">
              <FeaturedIcon icon={r.icon} tone={r.tone} size="lg" />
              <div>
                <p className="text-sm font-medium text-slate-500">{r.who}</p>
                <h3 className="text-lg font-semibold text-slate-900">{r.title}</h3>
              </div>
            </div>
            <ul className="flex flex-col gap-3">
              {r.points.map((p) => (
                <li key={p} className="flex gap-3 text-sm text-slate-600">
                  <CircleCheck className="mt-0.5 size-4.5 shrink-0 text-brand-600" aria-hidden="true" />
                  {p}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/* How it works                                                        */
/* ------------------------------------------------------------------ */

const STEPS: { icon: LucideIcon; status: string; title: string; text: string; dot: string }[] = [
  { icon: Camera, status: 'Reported', title: 'You post it', text: 'A photo, a pin and a short note. AI suggests the category and how serious it looks, and you can change both.', dot: 'bg-red-600' },
  { icon: ClipboardCheck, status: 'Verified', title: 'An admin checks it', text: 'Duplicates are merged so support adds up on one report instead of being spread over five.', dot: 'bg-brand-600' },
  { icon: HardHat, status: 'In progress', title: 'A crew is assigned', text: 'The most urgent problems rise to the top. The assigned crew gets it on their job list.', dot: 'bg-amber-500' },
  { icon: CircleCheck, status: 'Fixed', title: 'Fixed, with a photo', text: 'The crew uploads a photo of the repair. Everyone who supported it can see the result.', dot: 'bg-emerald-600' },
]

function HowItWorks() {
  return (
    <Section id="how-it-works" className="!bg-white">
      <SectionHead eyebrow="How it works" title="From a photo to a fixed street in four steps">
        Every report shows exactly where it is, so nobody has to call around to ask.
      </SectionHead>
      <ol className="relative mt-14 grid gap-8 md:grid-cols-4 md:gap-6">
        <span className="absolute top-6 right-[12.5%] left-[12.5%] hidden h-0.5 bg-gradient-to-r from-red-300 via-accent-400 to-emerald-400 md:block" aria-hidden="true" />
        {STEPS.map((s, i) => (
          <li key={s.status} className="relative flex gap-4 md:flex-col md:items-center md:text-center">
            <span className="ink relative flex size-12 shrink-0 items-center justify-center rounded-2xl shadow-md">
              <s.icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-white text-[0.6875rem] font-bold text-slate-900 ring-1 ring-slate-200">{i + 1}</span>
            </span>
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <span className={`size-1.5 rounded-full ${s.dot}`} aria-hidden="true" /> {s.status}
              </p>
              <h3 className="mt-1 font-semibold text-slate-900">{s.title}</h3>
              <p className="mt-1.5 text-sm text-slate-600">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/* Features                                                            */
/* ------------------------------------------------------------------ */

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Sparkles, title: 'Photo-first, with AI help', text: 'Start with a picture. AI suggests a title, category and severity. You stay in control and can edit everything.' },
  { icon: CopyCheck, title: 'No duplicate reports', text: 'Same kind of problem within 100 metres? You are offered the existing report to support instead.' },
  { icon: Zap, title: 'A priority you can read', text: 'Severity, neighbour support and days waiting add up to one score, and every report shows how it was worked out.' },
  { icon: ImageUp, title: 'Proof of every fix', text: 'A job cannot be closed without a completion photo, so "fixed" really means fixed.' },
  { icon: MapPinned, title: 'Map and feed', text: 'Scroll reports like a social feed, or switch to the map to see what is broken near you.' },
  { icon: BellRing, title: 'Open and public', text: 'Status history, comments and official replies are visible to everyone, not hidden in an inbox.' },
]

function Features() {
  return (
    <Section id="features">
      <SectionHead eyebrow="Why FixFirst" title="Built so the right problems get fixed first">
        Most complaint channels are a phone line or a form that disappears into an inbox. FixFirst keeps it in the open and puts
        the most urgent work at the top.
      </SectionHead>
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <div key={f.title} className="card shadow-xs ring-1 ring-slate-200/70">
            <FeaturedIcon icon={f.icon} tone="brand" />
            <h3 className="mt-4 font-semibold text-slate-900">{f.title}</h3>
            <p className="mt-1.5 text-sm text-slate-600">{f.text}</p>
          </div>
        ))}
      </div>
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/* Inspiration, final call to action, footer                           */
/* ------------------------------------------------------------------ */

function Inspiration() {
  const ideas: [LucideIcon, string, string][] = [
    [Camera, 'Start with a photo, pin it on a map', 'The approach that civic tools like FixMyStreet made popular.'],
    [Navigation, 'Reports in the open', 'Like SeeClickFix, anyone can see and back what others reported.'],
    [ListChecks, 'Track every status', 'Like Nepal’s Hello Sarkar portal, you always know where a complaint stands.'],
    [LayoutDashboard, 'Plus: priority and proof', 'FixFirst adds a clear priority score and a required photo for every fix.'],
  ]
  return (
    <Section id="ideas">
      <div className="grid items-start gap-10 lg:grid-cols-[1fr_1.4fr]">
        <div className="text-center lg:text-left">
          <p className="text-sm font-semibold text-brand-700">Built on ideas that work</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance text-slate-900">Learned from civic tools people already use</h2>
          <p className="mt-4 text-slate-600">
            Reporting tools around the world show what works: make reporting quick, keep it public, and close the loop. FixFirst
            brings those ideas together for a neighbourhood.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {ideas.map(([Icon, title, text]) => (
            <div key={title} className="flex gap-4 rounded-3xl bg-white p-5">
              <FeaturedIcon icon={Icon} tone="gray" />
              <div>
                <h3 className="font-semibold text-slate-900">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Section>
  )
}

function FinalCta() {
  const { primary, secondary } = useCtas()
  return (
    <section className="bg-canvas px-4 pb-16 sm:pb-24">
      <div className="ink relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] px-6 py-14 text-center sm:px-12 sm:py-20">
        <div className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-brand-500/30 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 size-80 rounded-full bg-accent-500/15 blur-3xl" aria-hidden="true" />
        <h2 className="relative text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Seen something broken today?</h2>
        <p className="relative mx-auto mt-4 max-w-xl text-white/70">
          It takes less than a minute to report, and every neighbour who supports it moves it up the list.
        </p>
        <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link to={primary.to} className="btn-accent min-h-12 px-6 text-base">
            <Camera className="size-5" aria-hidden="true" /> {primary.label}
          </Link>
          <Link to={secondary.to} className="btn min-h-12 px-6 text-base text-white ring-1 ring-white/25 ring-inset hover:bg-white/10">
            {secondary.label}
          </Link>
        </div>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer className="bg-navy-950 px-4 py-10">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-center text-sm text-slate-400 sm:flex-row sm:text-left">
        <div className="flex items-center gap-2.5">
          <img src="/favicon.svg" alt="" className="size-7" />
          <span className="font-semibold text-white">FixFirst</span>
        </div>
        <p className="max-w-md">
          Community repairs, reported by neighbours and fixed with proof. Map data © OpenStreetMap contributors.
        </p>
        <nav className="flex gap-5" aria-label="Footer">
          <Link to="/feed" className="hover:text-white">Feed</Link>
          <Link to="/feed?view=map" className="hover:text-white">Map</Link>
          <a href="#how-it-works" className="hover:text-white">How it works</a>
        </nav>
      </div>
    </footer>
  )
}

export function LandingPage() {
  return (
    <>
      <Hero />
      <FeedBoard />
      <WhoItsFor />
      <HowItWorks />
      <Features />
      <Inspiration />
      <FinalCta />
      <Footer />
    </>
  )
}
