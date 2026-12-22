import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { ReportDetail } from '../api/types'
import { useAuth } from '../auth/useAuth'

/** Support (= follow) or un-support a report, then refresh every view of it. */
export function useSupport(reportId: number) {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (on: boolean) => api<ReportDetail>(`/api/reports/${reportId}/support`, { method: on ? 'POST' : 'DELETE' }),
    onSuccess: (r) => {
      qc.setQueryData(['report', r.id, user?.id ?? null], r)
      qc.invalidateQueries({ queryKey: ['reports'] })
    },
  })
}
