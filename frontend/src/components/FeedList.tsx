import { useInfiniteQuery } from '@tanstack/react-query'
import { SearchX } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { api } from '../api/client'
import type { ReportPage } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { filterQuery, type ReportFilters } from '../lib/filters'
import { FeedPost } from './FeedPost'
import { EmptyState, ErrorState, Spinner } from './States'

const PAGE = 10

/** Endless feed: loads the next page when the bottom comes into view. */
export function FeedList({ filters, onClear }: { filters: ReportFilters; onClear: () => void }) {
  const { user } = useAuth()
  const qs = filterQuery(filters)
  const q = useInfiniteQuery({
    // viewer_supports depends on who is looking
    queryKey: ['reports', 'feed', qs, user?.id ?? null],
    queryFn: ({ pageParam }) => api<ReportPage>(`/api/reports?${filterQuery(filters, { limit: PAGE, offset: pageParam })}`),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.offset + last.items.length < last.total ? last.offset + PAGE : undefined),
  })

  const sentinel = useRef<HTMLDivElement>(null)
  const { hasNextPage, isFetchingNextPage, fetchNextPage, isFetchNextPageError } = q
  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasNextPage || isFetchNextPageError) return
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && !isFetchingNextPage) void fetchNextPage()
    }, { rootMargin: '600px' })
    io.observe(el)
    return () => io.disconnect()
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage])

  if (!q.data) {
    if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
    return <Spinner label="Loading the feed…" />
  }

  const items = q.data.pages.flatMap((p) => p.items)
  if (items.length === 0) {
    const filtered = qs !== 'sort=' + filters.sort
    return (
      <EmptyState
        icon={SearchX}
        title={filtered ? 'No reports match these filters' : 'No reports yet'}
        action={filtered ? <button className="btn-secondary" onClick={onClear}>Show everything</button> : undefined}
      >
        {filtered ? 'Try another category or status.' : 'Be the first to report a problem in your area.'}
      </EmptyState>
    )
  }

  return (
    <div className="space-y-4">
      {items.map((r) => (
        <FeedPost key={r.id} report={r} />
      ))}
      <div ref={sentinel} />
      {isFetchingNextPage && <Spinner label="Loading more…" />}
      {isFetchNextPageError && <ErrorState message="Couldn't load more posts." onRetry={() => void fetchNextPage()} />}
      {!hasNextPage && items.length > 3 && (
        <p className="py-6 text-center text-sm text-slate-400">You're all caught up.</p>
      )}
    </div>
  )
}
