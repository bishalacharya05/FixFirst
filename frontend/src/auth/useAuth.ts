import { useContext } from 'react'
import type { User } from '../api/types'
import { AuthContext, type AuthState } from './context'

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

/** Where to go after logging in: the page they came from if their role may open it, else their home.
 *  Coming from the landing page counts as "nowhere in particular": admins and workers go to their panel. */
export function afterLogin(user: User, from: string | undefined): string {
  // Match on the path only: "/reports/new?category=pothole" is still the residents-only report form.
  const path = from?.split(/[?#]/)[0]
  if (!from || !path || path === '/' || path === '/login' || path === '/register') return homeFor(user)
  // Admins and field workers always start in their own panel (or the panel page they were sent to log in from).
  if (user.role !== 'resident') {
    const home = homeFor(user)
    return path === home || path.startsWith(home + '/') ? from : home
  }
  const needs: [string, User['role']][] = [
    ['/admin', 'admin'], ['/worker', 'worker'], ['/my', 'resident'], ['/reports/new', 'resident'], ['/account', 'resident'],
  ]
  const rule = needs.find(([prefix]) => path === prefix || path.startsWith(prefix + '/'))
  return rule && rule[1] !== user.role ? homeFor(user) : from
}

export function homeFor(user: User): string {
  return user.role === 'admin' ? '/admin' : user.role === 'worker' ? '/worker' : '/feed'
}
