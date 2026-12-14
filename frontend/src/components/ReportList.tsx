import { useInfiniteQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { ReportPage } from '../api/types'
import { filterQuery, type ReportFilters } from '../lib/filters'
import { ReportCard } from './ReportCard'
import { EmptyState, ErrorState, Spinner } from './States'

const PAGE = 20

export function ReportList({ filters, onClear }: { filters: ReportFilters; onClear: () => void }) {
  const qs = filterQuery(filters)
  const q = useInfiniteQuery({
    queryKey: ['reports', 'list', qs],
    queryFn: ({ pageParam }) => api<ReportPage>(`/api/reports?${filterQuery(filters, { limit: PAGE, offset: pageParam })}`),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.offset + last.items.length < last.total ? last.offset + PAGE : undefined),
  })

  const loadMore = () => void q.fetchNextPage()
  const failedMore = q.isFetchNextPageError

  if (!q.data) {
    if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
    return <Spinner label="Loading reports…" />
  }

  const items = q.data.pages.flatMap((p) => p.items)
  const total = q.data.pages[0]?.total ?? 0

  if (total === 0) {
    const filtered = qs !== 'sort=' + filters.sort
    return (
      <EmptyState title={filtered ? 'No reports match these filters' : 'No reports yet'}>
        {filtered ? (
          <button className="text-brand-700 underline" onClick={onClear}>Clear filters</button>
        ) : (
          'Be the first to report a problem in your area.'
        )}
      </EmptyState>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500" aria-live="polite">
        {total} report{total === 1 ? '' : 's'}
      </p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((r) => (
          <li key={r.id}>
            <ReportCard report={r} />
          </li>
        ))}
      </ul>
      {q.hasNextPage && (
        <div className="text-center">
          <button className="btn-secondary" disabled={q.isFetchingNextPage} onClick={loadMore}>
            {q.isFetchingNextPage ? 'Loading…' : `Show more (${total - items.length} left)`}
          </button>
        </div>
      )}
      {failedMore && <ErrorState message="Couldn't load more reports." onRetry={loadMore} />}
    </div>
  )
}
