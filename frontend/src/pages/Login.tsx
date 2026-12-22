import { LogIn } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { afterLogin, useAuth } from '../auth/useAuth'
import { ErrorState } from '../components/States'
import { FeaturedIcon } from '../components/ui'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const user = await login(email, password)
      navigate(afterLogin(user, from), { replace: true })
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
          <FeaturedIcon icon={LogIn} tone="ink" size="lg" />
          <h1 className="mt-5 text-3xl font-semibold tracking-tight">Welcome back</h1>
          <p className="mt-1 text-slate-500">Log in to report and follow problems.</p>
        </div>
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" type="email" autoComplete="email" required className="input" placeholder="you@example.com"
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" type="password" autoComplete="current-password" required className="input"
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <ErrorState message={error} />}
        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy ? 'Logging in…' : 'Log in'}
        </button>
        <p className="text-center text-sm text-slate-500">
          New here? <Link to="/register" className="link">Create an account</Link>
        </p>
      </form>
    </div>
  )
}
