import { Link, NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/useAuth'

function DemoBanner() {
  return (
    <div className="bg-amber-400 px-4 py-1.5 text-center text-xs font-semibold text-amber-950">
      DEMO PROJECT: not a real government service. Reports here are not sent to any authority.
    </div>
  )
}

const navCls = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-2 text-sm font-medium ${isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100'}`

export function Layout() {
  const { user, logout } = useAuth()

  return (
    <div className="flex min-h-dvh flex-col">
      <DemoBanner />
      <header className="sticky top-0 z-[1100] border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2">
          <Link to="/" className="mr-auto flex items-center gap-2 font-bold text-brand-800">
            <img src="/favicon.svg" alt="" className="size-7" />
            FixFirst
          </Link>
          <nav className="flex items-center gap-1 overflow-x-auto">
            <NavLink to="/" end className={navCls}>
              Reports
            </NavLink>
            {user?.role === 'resident' && (
              <>
                <NavLink to="/my" className={navCls}>
                  Mine
                </NavLink>
                <Link to="/reports/new" className="btn-primary min-h-9 px-3">
                  + Report
                </Link>
              </>
            )}
            {user?.role === 'admin' && (
              <NavLink to="/admin" className={navCls}>
                Admin
              </NavLink>
            )}
            {user?.role === 'worker' && (
              <NavLink to="/worker" className={navCls}>
                My jobs
              </NavLink>
            )}
            {user ? (
              <button onClick={logout} className="rounded-md px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">
                Log out
              </button>
            ) : (
              <NavLink to="/login" className={navCls}>
                Log in
              </NavLink>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <Outlet />
      </main>
      <footer className="border-t border-slate-200 py-4 text-center text-xs text-slate-500">
        FixFirst is a portfolio demo. Map data © OpenStreetMap contributors.
      </footer>
    </div>
  )
}
