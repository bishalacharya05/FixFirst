import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { UserPlus } from 'lucide-react'
import { ErrorState } from '../components/States'
import { FeaturedIcon } from '../components/ui'

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await register(email, password, fullName)
      navigate('/feed', { replace: true })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-md py-4 lg:py-10">
      <form onSubmit={onSubmit} className="card space-y-5 sm:p-8">
        <div>
          <FeaturedIcon icon={UserPlus} tone="ink" size="lg" />
          <h1 className="mt-5 text-3xl font-semibold tracking-tight">Create an account</h1>
          <p className="mt-1 text-slate-500">Report problems in your area and support others' reports.</p>
        </div>
        <div>
          <label htmlFor="name" className="label">Full name</label>
          <input id="name" autoComplete="name" required minLength={2} maxLength={100} className="input"
            value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" type="email" autoComplete="email" required className="input"
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input id="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128}
            className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="hint">At least 8 characters.</p>
        </div>
        {error && <ErrorState message={error} />}
        <button type="submit" disabled={busy} className="btn-primary w-full">
          {busy ? 'Creating account…' : 'Create account'}
        </button>
        <p className="text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link to="/login" className="link">Log in</Link>
        </p>
      </form>
    </div>
  )
}
