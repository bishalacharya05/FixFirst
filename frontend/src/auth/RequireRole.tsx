import { Navigate, Outlet, useLocation } from 'react-router'
import type { Role } from '../api/types'
import { Lock } from 'lucide-react'
import { EmptyState, Spinner } from '../components/States'
import { useAuth } from './useAuth'

/** Route guard. The backend checks roles too; this only keeps the UI tidy. */
export function RequireRole({ roles }: { roles?: Role[] }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <Spinner label="Checking your session…" />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <EmptyState icon={Lock} title="Not allowed">
          Your account ({user.role}) can't open this page.
        </EmptyState>
      </div>
    )
  }
  return <Outlet />
}
