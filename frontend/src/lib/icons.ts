import { Cable, Construction, Droplets, Footprints, Grid3x3, Lightbulb, MapPin, TrafficCone, Trash2, TreeDeciduous, Waves, type LucideIcon } from 'lucide-react'
import type { Category } from '../api/types'

export const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  pothole: Construction,
  streetlight: Lightbulb,
  water_leak: Droplets,
  garbage: Trash2,
  drainage: Grid3x3,
  waterlogging: Waves,
  footpath: Footprints,
  electric_wire: Cable,
  traffic_signal: TrafficCone,
  fallen_tree: TreeDeciduous,
  other: MapPin,
}
