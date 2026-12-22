import { ClipboardList, HardHat, House, KeyRound, LayoutDashboard, LogOut, Map as MapIcon, Plus, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useSearchParams } from 'react-router'
import type { Role } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { Avatar, Brand } from './ui'

const ROLE_LABEL: Record<Role, string> = { resident: 'Resident', admin: 'Admin', worker: 'Field worker' }

/** Feed and Map are the same page (/?view=map), so "active" depends on the query string. */
function useActiveTab(): 'feed' | 'map' | 'my' | null {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  if (pathname === '/feed') return params.get('view') === 'map' ? 'map' : 'feed'
  if (pathname === '/my') return 'my'
  return null
}

function TopTab({ to, icon: Icon, label, active }: { to: string; icon: LucideIcon; label: string; active: boolean }) {
  return (
    <Link to={to} aria-current={active ? 'page' : undefined}
      className={`relative flex h-16 items-center px-1 transition ${active ? 'text-white' : 'text-slate-300 hover:text-white'}`}>
      <span className={`flex h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-medium ${active ? 'bg-white/10' : 'hover:bg-white/5'}`}>
        <Icon className="size-4.5" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
        {label}
      </span>
      {active && <span className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-accent-500" aria-hidden="true" />}
    </Link>
  )
}

function UserMenu() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!user) return null
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu"
        className="flex items-center rounded-full ring-2 ring-white/15 ring-offset-0 focus-visible:ring-accent-400">
        <Avatar name={user.full_name} />
        <span className="sr-only">Account menu</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-64 rounded-2xl bg-white p-2 shadow-xl ring-1 ring-slate-200">
          <div className="flex items-center gap-3 rounded-xl p-2">
            <Avatar name={user.full_name} />
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-900">{user.full_name}</p>
              <p className="text-xs text-slate-500">{ROLE_LABEL[user.role]}</p>
            </div>
          </div>
          <div className="my-1 h-px bg-slate-100" />
          <Link role="menuitem" to={user.role === 'resident' ? '/account' : `/${user.role}/account`} onClick={() => setOpen(false)}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-field">
            <KeyRound className="size-4 text-slate-500" aria-hidden="true" /> Account
          </Link>
          <button role="menuitem" onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-field">
            <LogOut className="size-4 text-slate-500" aria-hidden="true" /> Log out
          </button>
        </div>
      )}
    </div>
  )
}

/** Public site: a social-feed style top bar, plus a bottom tab bar on phones. */
export function SiteLayout() {
  const { user } = useAuth()
  const tab = useActiveTab()
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  const panel =
    user?.role === 'admin' ? { to: '/admin', label: 'Admin panel', icon: LayoutDashboard } :
    user?.role === 'worker' ? { to: '/worker', label: 'My jobs', icon: HardHat } : null

  return (
    <div className={`min-h-dvh pb-20 md:pb-0 ${pathname === '/' ? 'bg-navy-950' : 'bg-canvas'}`}>
      <header className="sticky top-0 z-[1100] border-b border-white/10 bg-navy-950/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
          <div className="flex flex-1 items-center gap-2">
            <Brand dark subtitle="Citizen action platform" />
          </div>

          <nav className="hidden md:flex" aria-label="Main">
            <TopTab to="/feed" icon={House} label="Feed" active={tab === 'feed'} />
            <TopTab to="/feed?view=map" icon={MapIcon} label="Map" active={tab === 'map'} />
            {user?.role === 'resident' && <TopTab to="/my" icon={ClipboardList} label="My reports" active={tab === 'my'} />}
          </nav>

          <div className="flex flex-1 items-center justify-end gap-2">
            {user?.role === 'resident' && (
              <Link to="/reports/new" className="btn-accent hidden md:inline-flex">
                <Plus className="size-4" aria-hidden="true" />
                Report a problem
              </Link>
            )}
            {panel && (
              <Link to={panel.to} className="btn hidden text-white ring-1 ring-white/20 ring-inset hover:bg-white/10 md:inline-flex">
                <panel.icon className="size-4" aria-hidden="true" />
                {panel.label}
              </Link>
            )}
            {user ? (
              <UserMenu />
            ) : (
              <>
                <Link to="/login" state={{ from: pathname }} className="btn px-3 text-slate-200 hover:bg-white/10 hover:text-white sm:px-5">Sign in</Link>
                <Link to="/register" className="btn-accent px-4 sm:px-5">Sign up</Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* The landing page lays out its own full-width sections. */}
      {pathname === '/' ? (
        <main><Outlet /></main>
      ) : (
        <main className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-4 sm:py-6">
          <Outlet />
        </main>
      )}

      {/* Phone tab bar */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-[1100] border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-md items-stretch justify-around px-2 pb-[env(safe-area-inset-bottom)]">
          <BottomTab to="/feed" icon={House} label="Feed" active={tab === 'feed'} />
          <BottomTab to="/feed?view=map" icon={MapIcon} label="Map" active={tab === 'map'} />
          {user?.role === 'resident' && (
            <Link to="/reports/new" className="my-1.5 flex flex-col items-center justify-center" aria-label="Report a problem">
              <span className="flex size-11 items-center justify-center rounded-full bg-accent-500 text-navy-950 shadow-md">
                <Plus className="size-6" aria-hidden="true" />
              </span>
            </Link>
          )}
          {user?.role === 'resident' && <BottomTab to="/my" icon={ClipboardList} label="Mine" active={tab === 'my'} />}
          {panel && <BottomTab to={panel.to} icon={panel.icon} label={panel.label} active={false} />}
        </div>
      </nav>
    </div>
  )
}

function BottomTab({ to, icon: Icon, label, active }: { to: string; icon: LucideIcon; label: string; active: boolean }) {
  return (
    <Link to={to} aria-current={active ? 'page' : undefined} className={`flex min-w-16 flex-col items-center justify-center gap-0.5 py-2 text-[0.6875rem] font-medium ${active ? 'text-brand-700' : 'text-slate-500'}`}>
      <Icon className="size-6" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
      {label}
    </Link>
  )
}
