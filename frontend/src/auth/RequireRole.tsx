import { Navigate, Outlet, useLocation } from 'react-router'
import type { Role } from '../api/types'
import { Spinner } from '../components/States'
import { useAuth } from './useAuth'

/** Route guard. The backend checks roles too; this only keeps the UI tidy. */
export function RequireRole({ roles }: { roles?: Role[] }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <Spinner label="Checking your session…" />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="card mx-auto mt-8 max-w-md text-center">
        <h1 className="text-lg font-semibold">Not allowed</h1>
        <p className="mt-1 text-sm text-slate-600">Your account ({user.role}) can't open this page.</p>
      </div>
    )
  }
  return <Outlet />
}
