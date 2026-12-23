import { Link, Navigate, Outlet, useLocation } from 'react-router'
import type { Role } from '../api/types'
import { Lock } from 'lucide-react'
import { EmptyState, Spinner } from '../components/States'
import { homeFor, useAuth } from './useAuth'

const ROLE_NAME: Record<Role, string> = { resident: 'residents', admin: 'admins', worker: 'field workers' }
const HOME_LABEL: Record<Role, string> = { resident: 'Go to the feed', admin: 'Go to the admin panel', worker: 'Go to my jobs' }

/** Route guard. The backend checks roles too; this only keeps the UI tidy. */
export function RequireRole({ roles }: { roles?: Role[] }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <Spinner label="Checking your session…" />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <EmptyState icon={Lock} title="Not allowed"
          action={<Link to={homeFor(user)} className="btn-primary">{HOME_LABEL[user.role]}</Link>}>
          This page is for {roles.map((r) => ROLE_NAME[r]).join(' and ')} only. You're signed in as {ROLE_NAME[user.role].replace(/s$/, '')}.
        </EmptyState>
      </div>
    )
  }
  return <Outlet />
}
