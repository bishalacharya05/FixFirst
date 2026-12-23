import { useState } from 'react'
import { Navigate, Outlet } from 'react-router'
import { tokenStore } from '../api/client'
import { homeFor, useAuth } from '../auth/useAuth'
import { Brand } from './ui'

/**
 * Login and sign-up: just the logo and the form, no site navigation.
 * Someone who was already signed in when they opened the page goes to their home instead.
 * (Not someone who signs in here: the login form sends them on to where they came from.)
 */
export function AuthLayout() {
  const { user } = useAuth()
  const [signedInOnArrival] = useState(() => tokenStore.get() !== null)

  if (signedInOnArrival && user) return <Navigate to={homeFor(user)} replace />

  return (
    <div className="flex min-h-dvh flex-col bg-canvas px-4 py-8 sm:py-12">
      <div className="mx-auto mb-2 flex w-full max-w-md justify-center">
        <Brand subtitle={null} />
      </div>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  )
}
