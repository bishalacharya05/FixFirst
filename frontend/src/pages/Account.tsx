import { KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { ErrorState, Notice } from '../components/States'
import { FeaturedIcon } from '../components/ui'

const ROLE_LABEL = { resident: 'Resident', admin: 'Admin', worker: 'Field worker' } as const

/** Account details and change password. Shared demo logins can't change their password. */
export function AccountPage() {
  const { user } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  if (!user) return null
  const isDemo = user.email.toLowerCase().endsWith('@fixfirst.demo')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setDone(false)
    if (next !== confirm) {
      setError('The new passwords don\u2019t match.')
      return
    }
    setBusy(true)
    try {
      await api<void>('/api/auth/change-password', {
        method: 'POST',
        json: { current_password: current, new_password: next },
      })
      setDone(true)
      setCurrent('')
      setNext('')
      setConfirm('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-md py-4 lg:py-10">
      <form onSubmit={(e) => void onSubmit(e)} className="card space-y-5 sm:p-8">
        <div>
          <FeaturedIcon icon={KeyRound} tone="ink" size="lg" />
          <h1 className="mt-5 text-3xl font-semibold tracking-tight">Your account</h1>
          <p className="mt-1 text-slate-500">
            {user.full_name} · {ROLE_LABEL[user.role]}
            <br />
            {user.email}
          </p>
        </div>

        {isDemo ? (
          <Notice tone="warning">
            This is a shared demo account, so its password can&rsquo;t be changed.
          </Notice>
        ) : (
          <>
            <h2 className="text-lg font-semibold tracking-tight">Change password</h2>
            <div>
              <label htmlFor="current" className="label">Current password</label>
              <input id="current" type="password" autoComplete="current-password" required maxLength={128}
                className="input" value={current} onChange={(e) => setCurrent(e.target.value)} />
            </div>
            <div>
              <label htmlFor="new" className="label">New password</label>
              <input id="new" type="password" autoComplete="new-password" required minLength={8} maxLength={128}
                className="input" value={next} onChange={(e) => setNext(e.target.value)} />
              <p className="hint">At least 8 characters.</p>
            </div>
            <div>
              <label htmlFor="confirm" className="label">Repeat new password</label>
              <input id="confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={128}
                className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </div>
            {error && <ErrorState message={error} />}
            {done && <Notice tone="success">Password changed. Use the new one next time you log in.</Notice>}
            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? 'Saving…' : 'Change password'}
            </button>
          </>
        )}
      </form>
    </div>
  )
}
