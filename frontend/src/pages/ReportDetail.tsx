import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { MapContainer, Marker, TileLayer } from 'react-leaflet'
import { Link, useLocation, useParams } from 'react-router'
import { api, ApiError } from '../api/client'
import type { ReportDetail } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { AdminActions } from '../components/AdminActions'
import { CategoryTag, SeverityMeter, StatusBadge } from '../components/Badges'
import { SupportButton } from '../components/SupportButton'
import { PriorityBreakdown } from '../components/charts/PriorityBreakdown'
import { ErrorState, Spinner } from '../components/States'
import { categoryLabel, cldResize, statusInfo, timeAgo } from '../lib/labels'
import { OSM_ATTRIBUTION, OSM_TILES, pinIcon } from '../lib/map'

export function ReportDetailPage() {
  const { id } = useParams()
  const navState = useLocation().state as { justCreated?: boolean; supported?: boolean } | null
  const { user } = useAuth()
  const q = useQuery({
    // viewer-specific fields (viewer_supports), so the key includes who is looking
    queryKey: ['report', Number(id), user?.id ?? null],
    queryFn: () => api<ReportDetail>(`/api/reports/${id}`),
    enabled: !!id && /^\d+$/.test(id),
  })
  const icon = useMemo(() => (q.data ? pinIcon('#0f766e', q.data.category) : undefined), [q.data])

  if (!id || !/^\d+$/.test(id)) return <ErrorState message="This report link is not valid." />
  if (q.isPending) return <Spinner label="Loading report…" />
  if (q.isError) {
    const notFound = q.error instanceof ApiError && q.error.status === 404
    return (
      <ErrorState
        message={notFound ? 'This report does not exist.' : q.error.message}
        onRetry={notFound ? undefined : () => void q.refetch()}
      />
    )
  }

  const r = q.data
  const photos = r.photos.filter((p) => p.kind === 'report')
  const proofs = r.photos.filter((p) => p.kind === 'proof')

  return (
    <article className="mx-auto max-w-3xl space-y-4">
      {navState?.supported && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          👍 Thanks! You're now supporting and following this report instead of filing a duplicate.
        </div>
      )}
      {navState?.justCreated && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          ✅ Thanks! Your report was submitted.
        </div>
      )}
      {r.merged_into_id && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
          This report was merged into{' '}
          <Link className="font-semibold underline" to={`/reports/${r.merged_into_id}`}>
            report #{r.merged_into_id}
          </Link>
          .
        </div>
      )}

      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={r.status} />
          <CategoryTag category={r.category} />
          <SeverityMeter severity={r.severity} />
        </div>
        <h1 className="text-2xl font-bold">{r.title}</h1>
        <p className="text-sm text-slate-500">
          Reported by {r.reporter.full_name} · {timeAgo(r.created_at)} · {r.supporter_count} supporter
          {r.supporter_count === 1 ? '' : 's'}
          {r.is_assigned && r.status === 'in_progress' && ' · 👷 assigned to a field crew'}
        </p>
        <SupportButton report={r} />
      </header>

      {r.priority && !r.merged_into_id && (
        <section className="card">
          <PriorityBreakdown priority={r.priority} fixed={r.status === 'fixed'} />
        </section>
      )}

      {user?.role === 'admin' && <AdminActions report={r} />}

      {photos.map((p) => (
        <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="block">
          <img src={cldResize(p.url, 1200)} alt={`Photo of: ${r.title}`}
            className="max-h-[28rem] w-full rounded-xl bg-slate-100 object-contain" />
        </a>
      ))}

      {r.ai_suggested && (
        <p className="text-xs text-slate-500">
          ✨ Started from an AI suggestion
          {(r.ai_suggested.category !== r.category || r.ai_suggested.severity !== r.severity) &&
            ` (AI said: ${categoryLabel(r.ai_suggested.category)}, severity ${r.ai_suggested.severity}; edited by the reporter)`}
          .
        </p>
      )}

      {r.description && (
        <section className="card">
          <h2 className="text-sm font-semibold text-slate-500">Note</h2>
          <p className="mt-1 whitespace-pre-line">{r.description}</p>
        </section>
      )}

      <section className="card space-y-2">
        <h2 className="text-sm font-semibold text-slate-500">Location</h2>
        {r.address_hint && <p>{r.address_hint}</p>}
        <div className="h-56 overflow-hidden rounded-lg">
          <MapContainer center={[r.latitude, r.longitude]} zoom={17} scrollWheelZoom={false} className="h-full w-full">
            <TileLayer url={OSM_TILES} attribution={OSM_ATTRIBUTION} maxZoom={19} />
            <Marker position={[r.latitude, r.longitude]} icon={icon} />
          </MapContainer>
        </div>
        <a className="text-sm text-brand-700 underline" target="_blank" rel="noreferrer"
          href={`https://www.openstreetmap.org/?mlat=${r.latitude}&mlon=${r.longitude}#map=18/${r.latitude}/${r.longitude}`}>
          Open in OpenStreetMap
        </a>
      </section>

      {proofs.length > 0 && (
        <section className="card">
          <h2 className="text-sm font-semibold text-slate-500">Proof of fix</h2>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {proofs.map((p) => (
              <img key={p.id} src={cldResize(p.url, 600)} alt="Proof of fix" className="rounded-lg" />
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <h2 className="text-sm font-semibold text-slate-500">History</h2>
        <ol className="mt-2 space-y-3 border-l-2 border-slate-200 pl-4">
          {r.history.map((h) => (
            <li key={h.id} className="relative">
              <span className="absolute top-1.5 -left-[1.3rem] size-2.5 rounded-full bg-brand-700" aria-hidden="true" />
              <p className="text-sm font-medium">
                {h.from_status === h.to_status ? 'Update' : statusInfo(h.to_status).label}
              </p>
              <p className="text-xs text-slate-500">
                {new Date(h.created_at).toLocaleString()} {h.changer && `· by ${h.changer.full_name}`}
              </p>
              {h.note && <p className="mt-0.5 text-sm text-slate-700">{h.note}</p>}
            </li>
          ))}
        </ol>
      </section>
    </article>
  )
}
