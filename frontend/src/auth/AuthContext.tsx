import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, tokenStore } from '../api/client'
import type { TokenResponse, User } from '../api/types'
import { AuthContext, type AuthState } from './context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [token, setToken] = useState(tokenStore.get())

  const me = useQuery({
    queryKey: ['me', token],
    queryFn: () => api<User>('/api/auth/me'),
    enabled: !!token,
    retry: false,
    staleTime: 5 * 60_000,
  })

  const logout = useCallback(() => {
    tokenStore.clear()
    setToken(null)
    qc.clear()
  }, [qc])

  // api() fires this when the server rejects our token (expired etc.)
  useEffect(() => {
    const onLogout = () => logout()
    window.addEventListener('fixfirst:logout', onLogout)
    return () => window.removeEventListener('fixfirst:logout', onLogout)
  }, [logout])

  const accept = useCallback(
    (res: TokenResponse) => {
      tokenStore.set(res.access_token)
      qc.setQueryData(['me', res.access_token], res.user)
      setToken(res.access_token)
      return res.user
    },
    [qc],
  )

  const login = useCallback(
    async (email: string, password: string) => {
      const form = new URLSearchParams({ username: email, password })
      return accept(await api<TokenResponse>('/api/auth/login', { method: 'POST', form }))
    },
    [accept],
  )

  const register = useCallback(
    async (email: string, password: string, fullName: string) =>
      accept(
        await api<TokenResponse>('/api/auth/register', {
          method: 'POST',
          json: { email, password, full_name: fullName },
        }),
      ),
    [accept],
  )

  const value = useMemo<AuthState>(
    () => ({
      user: token ? (me.data ?? null) : null,
      loading: !!token && me.isPending,
      login,
      register,
      logout,
    }),
    [token, me.data, me.isPending, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
