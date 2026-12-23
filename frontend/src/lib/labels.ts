import type { Category, Status } from '../api/types'

export const CATEGORIES: { value: Category; label: string; emoji: string }[] = [
  { value: 'pothole', label: 'Pothole', emoji: '🕳️' },
  { value: 'streetlight', label: 'Broken streetlight', emoji: '💡' },
  { value: 'water_leak', label: 'Water leak', emoji: '💧' },
  { value: 'garbage', label: 'Garbage', emoji: '🗑️' },
  { value: 'drainage', label: 'Blocked drain / sewage', emoji: '🚧' },
  { value: 'waterlogging', label: 'Waterlogging', emoji: '🌧️' },
  { value: 'footpath', label: 'Broken footpath', emoji: '🚶' },
  { value: 'electric_wire', label: 'Hanging electric wire', emoji: '⚡' },
  { value: 'traffic_signal', label: 'Traffic light / sign', emoji: '🚦' },
  { value: 'fallen_tree', label: 'Fallen tree', emoji: '🌳' },
  { value: 'other', label: 'Other', emoji: '📍' },
]

export const categoryLabel = (c: Category) => CATEGORIES.find((x) => x.value === c)?.label ?? c
export const categoryEmoji = (c: Category) => CATEGORIES.find((x) => x.value === c)?.emoji ?? '📍'

/** Status colours: Alert Red (needs attention), Civic Blue (checked), Safety Amber (crew on it), Success Green (fixed).
 *  `light` is the readable tint of the same colour on dark navy surfaces. */
export const STATUSES: { value: Status; label: string; cls: string; color: string; light: string }[] = [
  { value: 'reported', label: 'Reported', cls: 'bg-red-50 text-red-700', color: '#ef4444', light: '#f87171' },
  { value: 'verified', label: 'Verified', cls: 'bg-brand-50 text-brand-800', color: '#2563eb', light: '#93c5fd' },
  { value: 'in_progress', label: 'In progress', cls: 'bg-amber-50 text-amber-900', color: '#f59e0b', light: '#fbbf24' },
  { value: 'fixed', label: 'Fixed', cls: 'bg-green-50 text-green-800', color: '#16a34a', light: '#4ade80' },
]

export const statusInfo = (s: Status) => STATUSES.find((x) => x.value === s) ?? STATUSES[0]

export const SEVERITY_LABELS: Record<number, string> = {
  1: 'Minor',
  2: 'Low',
  3: 'Moderate',
  4: 'Serious',
  5: 'Dangerous',
}

export function timeAgo(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  const steps: [number, string][] = [
    [60, 'minute'],
    [3600, 'hour'],
    [86400, 'day'],
    [2592000, 'month'],
    [31536000, 'year'],
  ]
  let unit = steps[0]
  for (const st of steps) if (s >= st[0]) unit = st
  const n = Math.floor(s / unit[0])
  return `${n} ${unit[1]}${n === 1 ? '' : 's'} ago`
}

/** Ask Cloudinary for a resized, auto-format version of an uploaded photo. */
export function cldResize(url: string, w: number, h?: number): string {
  if (!url.includes('/image/upload/')) return url
  const t = h ? `c_fill,w_${w},h_${h},f_auto,q_auto` : `c_limit,w_${w},f_auto,q_auto`
  return url.replace('/image/upload/', `/image/upload/${t}/`)
}
