import {
  ClipboardList,
  ExternalLink,
  HardHat,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { Avatar, Brand } from './ui'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

const PANELS: Record<'admin' | 'worker', { title: string; home: string; groups: { label: string; items: NavItem[] }[] }> = {
  admin: {
    title: 'Admin panel',
    home: '/admin',
    groups: [
      {
        label: 'Overview',
        items: [{ to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true }],
      },
      {
        label: 'Manage',
        items: [
          { to: '/admin/reports', label: 'Reports', icon: ClipboardList },
          { to: '/admin/workers', label: 'Field workers', icon: Users },
        ],
      },
    ],
  },
  worker: {
    title: 'Field worker panel',
    home: '/worker',
    groups: [
      {
        label: 'Work',
        items: [
          { to: '/worker', label: 'Open jobs', icon: HardHat, end: true },
          { to: '/worker/done', label: 'Finished jobs', icon: History },
        ],
      },
    ],
  },
}

function Sidebar({ panel, onNavigate }: { panel: 'admin' | 'worker'; onNavigate?: () => void }) {
  const { user, logout } = useAuth()
  const cfg = PANELS[panel]
  const navCls = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 items-center gap-3 rounded-full px-4 text-sm font-medium transition ${
      isActive ? 'ink shadow-sm' : 'text-slate-600 hover:bg-black/5 hover:text-slate-900'
    }`

  return (
    <nav aria-label={cfg.title} className="flex min-h-full flex-col gap-7 px-4 pt-2 pb-6">
      <div className="px-2">
        <p className="text-xl font-semibold tracking-tight text-slate-900">Welcome, {user?.full_name.split(' ')[0]}</p>
        <p className="mt-0.5 text-sm text-slate-500">{cfg.title}</p>
      </div>

      {cfg.groups.map((g) => (
        <div key={g.label}>
          <p className="eyebrow mb-2 px-4">{g.label}</p>
          <ul className="flex flex-col gap-1">
            {g.items.map((it) => (
              <li key={it.to}>
                <NavLink to={it.to} end={it.end} className={navCls} onClick={onNavigate}>
                  <it.icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                  {it.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <div>
        <p className="eyebrow mb-2 px-4">You</p>
        <NavLink to={`${cfg.home}/account`} className={navCls} onClick={onNavigate}>
          <KeyRound className="size-5" strokeWidth={1.75} aria-hidden="true" />
          Account
        </NavLink>
      </div>

      <div>
        <p className="eyebrow mb-2 px-4">Public site</p>
        <Link to="/feed" onClick={onNavigate} className="flex min-h-11 items-center gap-3 rounded-full px-4 text-sm font-medium text-slate-600 hover:bg-black/5 hover:text-slate-900">
          <ExternalLink className="size-5" strokeWidth={1.75} aria-hidden="true" />
          Open the feed
        </Link>
      </div>

      <div className="mt-auto space-y-3">
        <button onClick={logout} className="btn-ghost w-full justify-start px-4">
          <LogOut className="size-5" strokeWidth={1.75} aria-hidden="true" />
          Log out
        </button>
      </div>
    </nav>
  )
}

/** Shell for the admin and field-worker panels: top bar, sidebar on desktop, drawer on phones. */
export function PanelLayout({ panel }: { panel: 'admin' | 'worker' }) {
  const { user } = useAuth()
  const [drawer, setDrawer] = useState(false)
  const { pathname } = useLocation()
  const cfg = PANELS[panel]

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  useEffect(() => {
    if (!drawer) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawer])

  return (
    <div className="min-h-dvh bg-white">
      <header className="sticky top-0 z-[1100] bg-white/95 backdrop-blur">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:h-20">
          <button className="btn-ghost -ml-2 size-11 px-0 lg:hidden" aria-label="Open menu" onClick={() => setDrawer(true)}>
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <Brand to={cfg.home} subtitle={cfg.title} />
          {user && (
            <div className="ml-auto flex items-center gap-3 rounded-full py-1 pr-1 pl-3 sm:bg-field">
              <span className="hidden text-right leading-tight sm:block">
                <span className="block text-sm font-semibold text-slate-900">{user.full_name}</span>
                <span className="block text-xs text-slate-500">{panel === 'admin' ? 'Admin' : 'Field worker'}</span>
              </span>
              <Avatar name={user.full_name} />
            </div>
          )}
        </div>
      </header>

      <div className="flex">
        <aside className="sticky top-20 hidden h-[calc(100dvh-5rem)] w-72 shrink-0 overflow-y-auto lg:block">
          <Sidebar panel={panel} />
        </aside>
        <main className="flex min-h-[calc(100dvh-4rem)] min-w-0 flex-1 flex-col bg-canvas px-4 py-6 sm:px-6 lg:min-h-[calc(100dvh-5rem)] lg:rounded-tl-[2.5rem] lg:px-10 lg:py-9">
          <div className="mx-auto w-full max-w-6xl flex-1">
            <Outlet />
          </div>
          <footer className="mx-auto mt-12 w-full max-w-6xl text-xs text-slate-400">
            Map data © OpenStreetMap contributors.
          </footer>
        </main>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-[1200] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex w-80 max-w-[85vw] flex-col overflow-y-auto bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between px-4">
              <Brand to={cfg.home} subtitle={cfg.title} />
              <button className="btn-ghost size-11 px-0" aria-label="Close menu" onClick={() => setDrawer(false)}>
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1">
              <Sidebar panel={panel} onNavigate={() => setDrawer(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
