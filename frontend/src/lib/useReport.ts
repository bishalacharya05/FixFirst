import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { ReportDetail } from '../api/types'
import { useAuth } from '../auth/useAuth'

export const isValidId = (id: string | undefined): id is string => !!id && /^\d+$/.test(id)

/** One report, as the current viewer sees it (viewer_supports differs per user). */
export function useReport(id: string | undefined) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['report', Number(id), user?.id ?? null],
    queryFn: () => api<ReportDetail>(`/api/reports/${id}`),
    enabled: isValidId(id),
  })
}
