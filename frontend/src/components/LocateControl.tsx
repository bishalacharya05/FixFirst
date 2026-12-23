import L from 'leaflet'
import { LocateFixed, LoaderCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CircleMarker, useMap, useMapEvents } from 'react-leaflet'

/**
 * "Show my location" button for a react-leaflet map: asks the browser for the position,
 * flies there and marks it. Render it inside <MapContainer>.
 */
export function LocateControl({ className = 'top-[5.25rem] left-2.5' }: { className?: string }) {
  const map = useMap()
  const ref = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [here, setHere] = useState<L.LatLng | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Clicks on the button must not pan or zoom the map underneath.
  useEffect(() => {
    if (ref.current) L.DomEvent.disableClickPropagation(ref.current)
  }, [])

  useMapEvents({
    locationfound: (e) => {
      setBusy(false)
      setError(null)
      setHere(e.latlng)
      map.flyTo(e.latlng, Math.max(map.getZoom(), 16))
    },
    locationerror: () => {
      setBusy(false)
      setError('Couldn’t get your location. Check the browser’s location permission.')
    },
  })

  return (
    <>
      <div ref={ref} className={`absolute z-[1000] ${className}`}>
        <button type="button" onClick={() => { setBusy(true); setError(null); map.locate({ enableHighAccuracy: true, timeout: 10000 }) }}
          className="flex size-[34px] items-center justify-center rounded-md border-2 border-black/20 bg-white bg-clip-padding text-slate-700 hover:bg-slate-50"
          aria-label="Show my location" title="Show my location">
          {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <LocateFixed className="size-4" aria-hidden="true" />}
        </button>
        {error && (
          <p role="alert" className="mt-2 w-56 rounded-lg bg-white px-3 py-2 text-xs text-red-700 shadow-md">{error}</p>
        )}
      </div>
      {here && (
        <CircleMarker center={here} radius={8} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }} />
      )}
    </>
  )
}
