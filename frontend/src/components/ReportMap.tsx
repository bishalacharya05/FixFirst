import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { DivIcon, Map as LeafletMap } from 'leaflet'
import { useEffect, useRef, useState } from 'react'
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { Link } from 'react-router'
import type { Category, ReportPage, Status } from '../api/types'
import { api } from '../api/client'
import { filterQuery, type ReportFilters } from '../lib/filters'
import { cldResize, STATUSES, statusInfo } from '../lib/labels'
import { KATHMANDU, OSM_ATTRIBUTION, OSM_TILES, pinIcon } from '../lib/map'
import { CategoryTag, SeverityMeter, StatusBadge } from './Badges'
import { ErrorState } from './States'

const MAX_MARKERS = 500

const iconCache = new Map<string, DivIcon>()
function iconFor(status: Status, category: Category): DivIcon {
  const key = `${status}:${category}`
  let icon = iconCache.get(key)
  if (!icon) {
    icon = pinIcon(statusInfo(status).color, category)
    iconCache.set(key, icon)
  }
  return icon
}

/** Rounded "minLng,minLat,maxLng,maxLat" of the visible area. */
function bboxOf(map: LeafletMap): string {
  const b = map.getBounds()
  const r = (n: number) => n.toFixed(4)
  return [r(Math.max(-180, b.getWest())), r(Math.max(-90, b.getSouth())), r(Math.min(180, b.getEast())), r(Math.min(90, b.getNorth()))].join(',')
}

/** Reports the visible area after the user stops panning/zooming. */
function BoundsWatcher({ onChange }: { onChange: (bbox: string) => void }) {
  const map = useMap()
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => onChange(bboxOf(map)), [map, onChange])
  useMapEvents({
    moveend: () => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => onChange(bboxOf(map)), 250)
    },
  })
  return null
}

export function ReportMap({ filters }: { filters: ReportFilters }) {
  const [bbox, setBbox] = useState<string | null>(null)
  const qs = filterQuery(filters, { limit: MAX_MARKERS, ...(bbox ? { bbox } : {}) })
  const q = useQuery({
    queryKey: ['reports', 'map', qs],
    queryFn: () => api<ReportPage>(`/api/reports?${qs}`),
    enabled: bbox !== null,
    placeholderData: keepPreviousData, // keep markers on screen while panning
  })

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
        <span aria-live="polite">
          {q.isFetching ? 'Updating…' : q.data ? `${q.data.total} report${q.data.total === 1 ? '' : 's'} in this area` : ' '}
        </span>
        <span className="flex flex-wrap gap-3">
          {STATUSES.map((s) => (
            <span key={s.value} className="inline-flex items-center gap-1 text-xs">
              <span className="size-2.5 rounded-full" style={{ background: s.color }} aria-hidden="true" />
              {s.label}
            </span>
          ))}
        </span>
      </div>

      {q.isError && <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />}
      {q.data && q.data.total > MAX_MARKERS && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Showing {MAX_MARKERS} of {q.data.total}. Zoom in to see the rest.
        </p>
      )}

      <div className="relative h-[65dvh] min-h-80 overflow-hidden rounded-xl border border-slate-300">
        <MapContainer center={KATHMANDU} zoom={13} className="h-full w-full">
          <TileLayer url={OSM_TILES} attribution={OSM_ATTRIBUTION} maxZoom={19} />
          <BoundsWatcher onChange={setBbox} />
          {q.data?.items.map((r) => (
            <Marker key={r.id} position={[r.latitude, r.longitude]} icon={iconFor(r.status, r.category)} title={r.title}>
              <Popup>
                <div className="w-52 space-y-1.5">
                  {r.thumbnail_url && (
                    <img src={cldResize(r.thumbnail_url, 400, 240)} alt="" className="h-28 w-full rounded object-cover" />
                  )}
                  <p className="m-0! font-semibold">{r.title}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={r.status} />
                    <CategoryTag category={r.category} />
                  </div>
                  <SeverityMeter severity={r.severity} />
                  <Link to={`/reports/${r.id}`} className="block font-medium text-brand-700 underline">
                    View report →
                  </Link>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
        {q.data && q.data.total === 0 && !q.isFetching && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center">
            <span className="rounded-full bg-white/95 px-4 py-2 text-sm text-slate-600 shadow">
              No reports here. Try zooming out or clearing filters.
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
