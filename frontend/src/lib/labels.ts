import type { Category, Status } from '../api/types'

export const CATEGORIES: { value: Category; label: string; emoji: string }[] = [
  { value: 'pothole', label: 'Pothole', emoji: '🕳️' },
  { value: 'streetlight', label: 'Broken streetlight', emoji: '💡' },
  { value: 'water_leak', label: 'Water leak', emoji: '💧' },
  { value: 'garbage', label: 'Garbage', emoji: '🗑️' },
  { value: 'other', label: 'Other', emoji: '📍' },
]

export const categoryLabel = (c: Category) => CATEGORIES.find((x) => x.value === c)?.label ?? c
export const categoryEmoji = (c: Category) => CATEGORIES.find((x) => x.value === c)?.emoji ?? '📍'

export const STATUSES: { value: Status; label: string; cls: string; color: string }[] = [
  { value: 'reported', label: 'Reported', cls: 'bg-slate-100 text-slate-700', color: '#475569' },
  { value: 'verified', label: 'Verified', cls: 'bg-sky-100 text-sky-800', color: '#0284c7' },
  { value: 'in_progress', label: 'In progress', cls: 'bg-amber-100 text-amber-900', color: '#d97706' },
  { value: 'fixed', label: 'Fixed', cls: 'bg-emerald-100 text-emerald-800', color: '#059669' },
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
