export type Role = 'resident' | 'admin' | 'worker'

export interface User {
  id: number
  email: string
  full_name: string
  role: Role
  created_at: string
}

export interface UserPublic {
  id: number
  full_name: string
}

export interface TokenResponse {
  access_token: string
  token_type: 'bearer'
  user: User
}

export type Category = 'pothole' | 'streetlight' | 'water_leak' | 'garbage' | 'other'
export type Status = 'reported' | 'verified' | 'in_progress' | 'fixed'

export interface Photo {
  id: number
  kind: 'report' | 'proof'
  url: string
  created_at: string
}

export interface HistoryEntry {
  id: number
  from_status: Status | null
  to_status: Status
  note: string
  created_at: string
  changer: UserPublic | null
}

export interface ReportSummary {
  id: number
  title: string
  category: Category
  severity: number
  status: Status
  latitude: number
  longitude: number
  supporter_count: number
  created_at: string
  thumbnail_url: string | null
}

export interface ReportDetail extends ReportSummary {
  description: string
  address_hint: string | null
  reporter: UserPublic
  photos: Photo[]
  history: HistoryEntry[]
  merged_into_id: number | null
  ai_suggested: AISuggestion | null
  updated_at: string
  fixed_at: string | null
}

export interface ReportPage {
  items: ReportSummary[]
  total: number
  limit: number
  offset: number
}

export interface AISuggestion {
  category: Category
  severity: number
  title: string
}

export interface AnalyzeResponse {
  suggestion: AISuggestion | null
  message: string | null
}

export type SortBy = 'newest' | 'oldest' | 'severity' | 'supporters'
