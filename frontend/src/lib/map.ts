import L from 'leaflet'
import type { Category } from '../api/types'
import { categoryEmoji } from './labels'

export const KATHMANDU: [number, number] = [27.7172, 85.324]

export const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

/** SVG pin as a divIcon (avoids Leaflet's default PNG icons, which break under bundlers). */
export function pinIcon(color = '#0f766e', category?: Category): L.DivIcon {
  const emoji = category ? categoryEmoji(category) : ''
  return L.divIcon({
    className: '',
    iconSize: [32, 42],
    iconAnchor: [16, 42],
    popupAnchor: [0, -38],
    html: `<div style="position:relative;width:32px;height:42px">
      <svg width="32" height="42" viewBox="0 0 32 42" aria-hidden="true">
        <path d="M16 0C7.2 0 0 7 0 15.6 0 27.3 16 42 16 42s16-14.7 16-26.4C32 7 24.8 0 16 0z" fill="${color}" stroke="white" stroke-width="2"/>
      </svg>
      <span style="position:absolute;top:6px;left:0;width:32px;text-align:center;font-size:15px;line-height:20px">${emoji}</span>
    </div>`,
  })
}
