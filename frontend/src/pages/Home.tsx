import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { EmptyState, ErrorState, Spinner } from '../components/States'

export function HomePage() {
  const { user } = useAuth()
  // Phase 1: just proves the frontend can reach the API.
  const health = useQuery({ queryKey: ['health'], queryFn: () => api<{ status: string }>('/api/health') })

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-bold sm:text-3xl">Local problems, fixed in the right order</h1>
        <p className="mt-2 max-w-prose text-slate-600">
          Report potholes, broken streetlights, water leaks and garbage. Support reports you care about, and see
          which ones get fixed first.
        </p>
        {!user && (
          <div className="mt-4 flex gap-2">
            <Link to="/register" className="btn-primary">Get started</Link>
            <Link to="/login" className="btn-secondary">Log in</Link>
          </div>
        )}
        {user && <p className="mt-4 text-sm">Logged in as <strong>{user.full_name}</strong> ({user.role}).</p>}
        {user?.role === 'resident' && (
          <Link to="/reports/new" className="btn-primary mt-3">
            📷 Report a problem
          </Link>
        )}
      </section>

      {health.isPending && <Spinner label="Connecting to the server…" />}
      {health.isError && <ErrorState message={health.error.message} onRetry={() => void health.refetch()} />}
      {health.isSuccess && (
        <EmptyState title="No reports yet">The map and list of reports arrive in phase 3.</EmptyState>
      )}
    </div>
  )
}
