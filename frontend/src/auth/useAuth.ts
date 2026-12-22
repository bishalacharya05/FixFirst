import { useContext } from 'react'
import type { User } from '../api/types'
import { AuthContext, type AuthState } from './context'

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

/** Where to go after logging in: the page they came from if their role may open it, else their home. */
export function afterLogin(user: User, from: string | undefined): string {
  if (!from || from === '/login' || from === '/register') return homeFor(user)
  const needs: [string, User['role']][] = [['/admin', 'admin'], ['/worker', 'worker'], ['/my', 'resident'], ['/reports/new', 'resident']]
  const rule = needs.find(([prefix]) => from === prefix || from.startsWith(prefix + '/'))
  return rule && rule[1] !== user.role ? homeFor(user) : from
}

export function homeFor(user: User): string {
  return user.role === 'admin' ? '/admin' : user.role === 'worker' ? '/worker' : '/feed'
}
