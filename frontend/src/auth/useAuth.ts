import { useContext } from 'react'
import type { User } from '../api/types'
import { AuthContext, type AuthState } from './context'

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

export function homeFor(user: User): string {
  return user.role === 'admin' ? '/admin' : user.role === 'worker' ? '/worker' : '/'
}
