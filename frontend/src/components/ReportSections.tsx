import { BadgeCheck, CircleCheck, ExternalLink, GitMerge, HardHat, History, MapPin, ThumbsUp } from 'lucide-react'
import { useMemo } from 'react'
import { MapContainer, Marker, TileLayer } from 'react-leaflet'
import { Link } from 'react-router'
import type { ReportDetail } from '../api/types'
import { cldResize, statusInfo, STATUSES } from '../lib/labels'
import { OSM_ATTRIBUTION, OSM_TILES, pinIcon } from '../lib/map'
import { Notice } from './States'
import { SectionTitle } from './ui'

/** Reported → Verified → In progress → Fixed, with the current step highlighted. */
export function Progress({ report: r }: { report: ReportDetail }) {
  const at = STATUSES.findIndex((s) => s.value === r.status)
  const latest = [...r.history].reverse().find((h) => h.note)
  return (
    <section className="card space-y-4">
      <h2 className="text-lg font-semibold tracking-tight">Where it's at</h2>
      <ol className="grid grid-cols-4 gap-2" aria-label="Progress">
        {STATUSES.map((s, i) => (
          <li key={s.value} className="space-y-2">
            <span className={`block h-1.5 rounded-full ${i <= at ? 'bg-brand-600' : 'bg-slate-200'}`} />
            <span className={`block text-xs ${i === at ? 'font-semibold text-slate-900' : i < at ? 'text-slate-600' : 'text-slate-400'}`}>
              {s.label}
              {i === at && <span className="sr-only"> (current)</span>}
            </span>
          </li>
        ))}
      </ol>
      {r.status === 'in_progress' && r.is_assigned && (
        <p className="flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <HardHat className="size-4 shrink-0" aria-hidden="true" /> A field crew is working on it.
        </p>
      )}
      {r.status === 'fixed' && (
        <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
          Fixed{r.fixed_at && ` on ${new Date(r.fixed_at).toLocaleDateString()}`}. Still broken? Say so in the comments.
        </p>
      )}
      {latest && r.status !== 'fixed' && (
        <p className="text-sm text-slate-600">
          <span className="font-medium text-slate-900">Latest update:</span> {latest.note}
        </p>
      )}
    </section>
  )
}

export function ReportNotices({ report: r, navState }: { report: ReportDetail; navState: { justCreated?: boolean; supported?: boolean } | null }) {
  if (!navState?.supported && !navState?.justCreated && !r.merged_into_id) return null
  return (
    <div className="space-y-3">
      {navState?.supported && (
        <Notice tone="success" icon={ThumbsUp}>Thanks! You're now supporting and following this report instead of posting a duplicate.</Notice>
      )}
      {navState?.justCreated && <Notice tone="success" icon={CircleCheck}>Thanks! Your report is posted. You'll see updates here.</Notice>}
      {r.merged_into_id && (
        <Notice tone="info" icon={GitMerge}>
          This was a duplicate and was merged into{' '}
          <Link className="font-semibold underline" to={`/reports/${r.merged_into_id}`}>report #{r.merged_into_id}</Link>. Follow that one instead.
        </Notice>
      )}
    </div>
  )
}

export function ProofCard({ report: r }: { report: ReportDetail }) {
  const proofs = r.photos.filter((p) => p.kind === 'proof')
  if (proofs.length === 0) return null
  return (
    <section className="card">
      <SectionTitle icon={BadgeCheck}>Proof of fix</SectionTitle>
      <div className="grid grid-cols-2 gap-3">
        {proofs.map((p) => (
          <a key={p.id} href={p.url} target="_blank" rel="noreferrer">
            <img src={cldResize(p.url, 600)} alt="Photo of the finished repair" className="rounded-2xl" />
          </a>
        ))}
      </div>
    </section>
  )
}

export function LocationCard({ report: r }: { report: ReportDetail }) {
  const icon = useMemo(() => pinIcon(statusInfo(r.status).color, r.category), [r.category, r.status])
  return (
    <section className="card">
      <SectionTitle
        icon={MapPin}
        right={
          <a className="btn-ghost btn-sm" target="_blank" rel="noreferrer"
            href={`https://www.openstreetmap.org/?mlat=${r.latitude}&mlon=${r.longitude}#map=18/${r.latitude}/${r.longitude}`}>
            Open map <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        }
      >
        Location
      </SectionTitle>
      {r.address_hint && <p className="mb-3 text-slate-700">{r.address_hint}</p>}
      <div className="h-56 overflow-hidden rounded-2xl">
        <MapContainer center={[r.latitude, r.longitude]} zoom={17} scrollWheelZoom={false} className="h-full w-full">
          <TileLayer url={OSM_TILES} attribution={OSM_ATTRIBUTION} maxZoom={19} />
          <Marker position={[r.latitude, r.longitude]} icon={icon} />
        </MapContainer>
      </div>
    </section>
  )
}

export function HistoryCard({ report: r }: { report: ReportDetail }) {
  return (
    <section className="card">
      <SectionTitle icon={History}>History</SectionTitle>
      <ol className="space-y-4">
        {r.history.map((h, i) => (
          <li key={h.id} className="relative flex gap-4">
            {i < r.history.length - 1 && <span className="absolute top-6 bottom-[-1rem] left-[0.6875rem] w-px bg-slate-200" aria-hidden="true" />}
            <span className="relative mt-1 flex size-6 shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-slate-200" aria-hidden="true">
              <span className="size-2.5 rounded-full" style={{ background: statusInfo(h.to_status).color }} />
            </span>
            <div className="min-w-0 flex-1 pb-1">
              <p className="text-sm font-semibold text-slate-900">{h.from_status === h.to_status ? 'Update' : statusInfo(h.to_status).label}</p>
              <p className="text-xs text-slate-500">
                {new Date(h.created_at).toLocaleString()} {h.changer && `· by ${h.changer.full_name}`}
              </p>
              {h.note && <p className="mt-1.5 rounded-xl bg-field px-3 py-2 text-sm text-slate-700">{h.note}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
