import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { homeFor, useAuth } from '../auth/useAuth'
import { ErrorState } from '../components/States'

const DEMO = [
  { label: 'Resident', email: 'resident@fixfirst.demo' },
  { label: 'Admin', email: 'admin@fixfirst.demo' },
  { label: 'Field worker', email: 'worker@fixfirst.demo' },
]

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function doLogin(e: string, p: string) {
    setBusy(true)
    setError(null)
    try {
      const user = await login(e, p)
      navigate(from ?? homeFor(user), { replace: true })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void doLogin(email, password)
  }

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="text-2xl font-bold">Log in</h1>
      <form onSubmit={onSubmit} className="card mt-4 space-y-4">
        <div>
          <label htmlFor="email" className="label">
            Email
          </label>
          <input id="email" type="email" autoComplete="email" required className="input"
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label htmlFor="password" className="label">
            Password
          </label>
          <input id="password" type="password" autoComplete="current-password" required className="input"
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <ErrorState message={error} />}
        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy ? 'Logging in…' : 'Log in'}
        </button>
        <p className="text-center text-sm text-slate-600">
          New here?{' '}
          <Link to="/register" className="font-medium text-brand-700 underline">
            Create an account
          </Link>
        </p>
      </form>

      <div className="card mt-4">
        <p className="text-sm font-medium">Try a demo account</p>
        <p className="text-xs text-slate-500">Password for all: demo1234</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {DEMO.map((d) => (
            <button key={d.email} type="button" disabled={busy} className="btn-secondary px-2 text-xs"
              onClick={() => void doLogin(d.email, 'demo1234')}>
              {d.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
