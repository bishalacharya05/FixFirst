import { LocateFixed } from 'lucide-react'
import type { Marker as LeafletMarker } from 'leaflet'
import { useEffect, useMemo, useState } from 'react'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { KATHMANDU, OSM_ATTRIBUTION, OSM_TILES, pinIcon } from '../lib/map'

export interface LatLng {
  lat: number
  lng: number
}

/** MapContainer props are fixed after mount, so recentering goes through useMap(). */
function FlyTo({ target }: { target: LatLng | null }) {
  const map = useMap()
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 17))
  }, [map, target])
  return null
}

function ClickToPlace({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) })
  return null
}

export function MapPicker({ value, onChange }: { value: LatLng | null; onChange: (p: LatLng) => void }) {
  const [locating, setLocating] = useState(false)
  const [geoError, setGeoError] = useState<string | null>(null)
  const [flyTarget, setFlyTarget] = useState<LatLng | null>(null)
  const icon = useMemo(() => pinIcon(), [])

  function useMyLocation() {
    if (!('geolocation' in navigator)) {
      setGeoError('Your browser cannot share its location. Tap the map instead.')
      return
    }
    setLocating(true)
    setGeoError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        onChange(p)
        setFlyTarget(p)
        setLocating(false)
      },
      (err) => {
        setLocating(false)
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied. Tap the map to place the pin instead.'
            : "Couldn't get your location. Tap the map to place the pin instead.",
        )
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    )
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={useMyLocation} disabled={locating} className="btn-secondary">
          <LocateFixed className="size-4" aria-hidden="true" />
          {locating ? 'Finding you…' : 'Use my location'}
        </button>
        <span className="text-xs text-slate-500">or tap the map, then drag the pin to adjust</span>
      </div>
      <div className="h-72 overflow-hidden rounded-2xl sm:h-80">
        <MapContainer center={value ? [value.lat, value.lng] : KATHMANDU} zoom={value ? 17 : 13} className="h-full w-full">
          <TileLayer url={OSM_TILES} attribution={OSM_ATTRIBUTION} maxZoom={19} />
          <ClickToPlace onPick={onChange} />
          <FlyTo target={flyTarget} />
          {value && (
            <Marker
              position={[value.lat, value.lng]}
              icon={icon}
              draggable
              eventHandlers={{
                dragend: (e) => {
                  const ll = (e.target as LeafletMarker).getLatLng()
                  onChange({ lat: ll.lat, lng: ll.lng })
                },
              }}
            />
          )}
        </MapContainer>
      </div>
      {geoError && <p className="mt-2 text-sm text-amber-700">{geoError}</p>}
      {value && (
        <p className="mt-1 text-xs text-slate-500">
          {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
        </p>
      )}
    </div>
  )
}
