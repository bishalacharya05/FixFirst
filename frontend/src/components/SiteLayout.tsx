import { ClipboardList, House, KeyRound, LogOut, Map as MapIcon, Menu, Plus, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, Outlet, useLocation, useSearchParams } from 'react-router'
import type { Role } from '../api/types'
import { homeFor, useAuth } from '../auth/useAuth'
import { PanelLayout } from './PanelLayout'
import { Avatar, Brand } from './ui'

const ROLE_LABEL: Record<Role, string> = { resident: 'Resident', admin: 'Admin', worker: 'Field worker' }

/** Feed and Map are the same page (/?view=map), so "active" depends on the query string. */
function useActiveTab(): 'home' | 'feed' | 'map' | 'my' | null {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  if (pathname === '/') return 'home'
  if (pathname === '/feed') return params.get('view') === 'map' ? 'map' : 'feed'
  if (pathname === '/my') return 'my'
  return null
}

/** Desktop nav link: a rounded pill, light blue on the current page. */
function TopTab({ to, label, active }: { to: string; label: string; active: boolean }) {
  return (
    <Link to={to} aria-current={active ? 'page' : undefined}
      className={`flex h-10 items-center rounded-full px-4 text-[0.9375rem] font-semibold transition ${
        active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'
      }`}>
      {label}
    </Link>
  )
}

/** Blue pill button in the nav. */
const NAV_CTA =
  'inline-flex h-11 items-center gap-2 rounded-full bg-brand-600 px-5 text-[0.9375rem] font-semibold whitespace-nowrap text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500'

/** Phone menu link. */
function MenuLink({ to, label, icon: Icon, active }: { to: string; label: string; icon: LucideIcon; active: boolean }) {
  return (
    <Link to={to} aria-current={active ? 'page' : undefined}
      className={`flex min-h-12 items-center gap-3 rounded-2xl px-3 text-base font-medium ${
        active ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-slate-50'
      }`}>
      <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
      {label}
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
        className="flex items-center rounded-full ring-2 ring-white shadow-sm focus-visible:ring-brand-400">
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

/** Public pages staff never need while signed in: they go straight to their panel instead. */
const STAFF_REDIRECT = new Set(['/'])

/** Public site: a social-feed style top bar, plus a bottom tab bar on phones. */
export function SiteLayout() {
  const { user } = useAuth()
  const tab = useActiveTab()
  const { pathname } = useLocation()

  const { search, hash } = useLocation()
  // The phone menu remembers the page it was opened on, so it closes when the page changes.
  const here = pathname + search
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const menuOpen = menuFor === here

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  // Admins and field workers live in their panel; they never see the public navigation.
  if (user && user.role !== 'resident') {
    if (STAFF_REDIRECT.has(pathname)) return <Navigate to={homeFor(user)} replace />
    // The admin's own report page shows the same post plus the admin actions.
    const reportId = user.role === 'admin' ? /^\/reports\/(\d+)$/.exec(pathname)?.[1] : undefined
    if (reportId) return <Navigate to={`/admin/reports/${reportId}${hash}`} replace />
    // Other public pages (the feed, a job's report for a field worker) open inside the panel.
    return <PanelLayout panel={user.role} />
  }

  return (
    <div className={`min-h-dvh pb-20 md:pb-0 ${pathname === '/' ? 'bg-slate-50' : 'bg-canvas'}`}>
      {/* Floating, frosted pill nav. On the homepage the hero runs underneath it (negative margin = its height). */}
      <header className={`sticky top-0 z-[1100] px-3 pt-3 sm:px-4 sm:pt-4 ${tab === 'home' ? '-mb-[4.75rem] sm:-mb-[5.5rem]' : ''}`}>
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 rounded-full bg-white/85 py-2 pr-2 pl-3 shadow-[0_10px_40px_-12px_rgba(15,23,42,0.25)] ring-1 ring-slate-200/70 backdrop-blur-xl backdrop-saturate-150 sm:h-[4.5rem] sm:pl-5">
          <Brand subtitle={null} />

          <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Main">
            <TopTab to="/" label="Home" active={tab === 'home'} />
            <TopTab to="/feed" label="Reports" active={tab === 'feed'} />
            <TopTab to="/feed?view=map" label="Map" active={tab === 'map'} />
            {user?.role === 'resident' && <TopTab to="/my" label="My reports" active={tab === 'my'} />}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {/* The homepage hero has its own big "Report an issue" button, so this one is only shown elsewhere. */}
            {user?.role === 'resident' && tab !== 'home' && (
              <Link to="/reports/new" className={`${NAV_CTA} hidden md:inline-flex`}>
                <Plus className="size-4.5" aria-hidden="true" />
                Report an issue
              </Link>
            )}
            {user ? (
              <span className="pr-1"><UserMenu /></span>
            ) : (
              <div className="hidden items-center gap-1 md:flex">
                <Link to="/login" state={{ from: pathname }} className="flex h-11 items-center rounded-full px-4 text-[0.9375rem] font-semibold text-slate-600 hover:bg-slate-900/5 hover:text-slate-900">Sign in</Link>
                <Link to="/register" className={NAV_CTA}>Sign up</Link>
              </div>
            )}
            <button type="button" className="flex size-11 items-center justify-center rounded-full text-slate-700 hover:bg-slate-900/5 md:hidden" aria-expanded={menuOpen}
              aria-controls="mobile-menu" aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuFor(menuOpen ? null : here)}>
              {menuOpen ? <X className="size-6" aria-hidden="true" /> : <Menu className="size-6" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav id="mobile-menu" aria-label="Menu" className="mx-auto mt-2 max-w-6xl rounded-3xl bg-white p-3 shadow-xl ring-1 ring-slate-200 md:hidden">
            <div className="flex flex-col gap-1">
              <MenuLink to="/" label="Home" icon={House} active={tab === 'home'} />
              <MenuLink to="/feed" label="Reports" icon={ClipboardList} active={tab === 'feed'} />
              <MenuLink to="/feed?view=map" label="Map" icon={MapIcon} active={tab === 'map'} />
              {user?.role === 'resident' && <MenuLink to="/my" label="My reports" icon={ClipboardList} active={tab === 'my'} />}
              {user?.role === 'resident' && <MenuLink to="/reports/new" label="Report an issue" icon={Plus} active={false} />}
            </div>
            {!user && (
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
                <Link to="/login" state={{ from: pathname }} className="btn-secondary min-h-12">Sign in</Link>
                <Link to="/register" className="btn-primary min-h-12">Sign up</Link>
              </div>
            )}
          </nav>
        )}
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
