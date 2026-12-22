import { Construction, Droplets, Lightbulb, MapPin, Trash2, type LucideIcon } from 'lucide-react'
import type { Category } from '../api/types'

export const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  pothole: Construction,
  streetlight: Lightbulb,
  water_leak: Droplets,
  garbage: Trash2,
  other: MapPin,
}
