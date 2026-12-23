import type { LucideIcon } from 'lucide-react'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import type { ReactNode, SelectHTMLAttributes } from 'react'
import { Link } from 'react-router'
import type { Category } from '../api/types'
import { CATEGORY_ICONS } from '../lib/icons'

/** Big page title with an optional back link, description and actions. */
export function PageHeader({
  title,
  description,
  actions,
  back,
  eyebrow,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  back?: { to: string; label: string }
  eyebrow?: ReactNode
}) {
  return (
    <div className="mb-6 sm:mb-8">
      {back && (
        <Link to={back.to} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && <div className="mb-2">{eyebrow}</div>}
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">{title}</h1>
          {description && <p className="mt-2 max-w-2xl text-base text-slate-500">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  )
}

const TONES = {
  gray: 'bg-field text-slate-600',
  brand: 'bg-brand-50 text-brand-700',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-600',
  green: 'bg-emerald-50 text-emerald-700',
  violet: 'bg-violet-50 text-violet-700',
  ink: 'ink',
} as const

/** Rounded, tinted square holding an icon. */
export function FeaturedIcon({
  icon: Icon,
  tone = 'gray',
  size = 'md',
}: {
  icon: LucideIcon
  tone?: keyof typeof TONES
  size?: 'sm' | 'md' | 'lg'
}) {
  const box = size === 'sm' ? 'size-8 rounded-lg' : size === 'lg' ? 'size-12 rounded-2xl' : 'size-10 rounded-xl'
  const ic = size === 'sm' ? 'size-4' : size === 'lg' ? 'size-6' : 'size-5'
  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${box} ${TONES[tone]}`} aria-hidden="true">
      <Icon className={ic} strokeWidth={1.75} />
    </span>
  )
}

export function CategoryIcon({ category, className = 'size-4' }: { category: Category; className?: string }) {
  const Icon = CATEGORY_ICONS[category]
  return <Icon className={className} strokeWidth={1.75} aria-hidden="true" />
}

/** Card section title with an optional icon and right-side slot. */
export function SectionTitle({ icon, children, right }: { icon?: LucideIcon; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-3 text-lg font-semibold tracking-tight text-slate-900">
        {icon && <FeaturedIcon icon={icon} size="sm" />}
        {children}
      </h2>
      {right}
    </div>
  )
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')

const AVATAR_TONES = [
  'bg-brand-100 text-brand-800',
  'bg-sky-100 text-sky-800',
  'bg-amber-100 text-amber-900',
  'bg-violet-100 text-violet-800',
  'bg-rose-100 text-rose-800',
  'bg-emerald-100 text-emerald-800',
]

/** Initials in a circle; the colour is stable per name. */
export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const tone = AVATAR_TONES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length]
  const box = size === 'sm' ? 'size-8 text-xs' : size === 'lg' ? 'size-11 text-base' : 'size-10 text-sm'
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${box} ${tone}`} aria-hidden="true">
      {initials(name)}
    </span>
  )
}

/** Logo + name. Pass subtitle={null} for the bold wordmark-only version (public site nav). */
export function Brand({ to = '/', subtitle = 'Community repairs', dark = false }: { to?: string; subtitle?: string | null; dark?: boolean }) {
  return (
    <Link to={to} className="flex shrink-0 items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500">
      <img src="/favicon.svg" alt="" className={subtitle === null ? 'size-9 sm:size-10' : 'size-8'} />
      {subtitle === null ? (
        <span className={`text-xl font-bold tracking-tight sm:text-2xl ${dark ? 'text-white' : 'text-slate-900'}`}>FixFirst</span>
      ) : (
        <span className="leading-tight">
          <span className={`block text-base font-semibold tracking-tight ${dark ? 'text-white' : 'text-slate-900'}`}>FixFirst</span>
          <span className={`hidden text-xs whitespace-nowrap sm:block ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{subtitle}</span>
        </span>
      )}
    </Link>
  )
}

/**
 * Styled dropdown: a native <select> (keyboard and screen-reader friendly) with our own chevron.
 * `pill` sits on the grey page next to the filter chips; `field` matches form inputs.
 */
export function Select({
  variant = 'pill',
  icon: Icon,
  wrapperClassName = '',
  className = '',
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { variant?: 'pill' | 'field'; icon?: LucideIcon; wrapperClassName?: string }) {
  const base =
    variant === 'pill'
      ? 'min-h-10 rounded-full bg-white text-sm font-medium text-slate-700 shadow-xs ring-1 ring-slate-200 ring-inset hover:bg-slate-50 hover:ring-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500'
      : 'input'
  return (
    <span className={`relative inline-flex items-center ${wrapperClassName}`}>
      {Icon && <Icon className="pointer-events-none absolute left-3.5 size-4 text-slate-500" aria-hidden="true" />}
      <select
        {...props}
        className={`w-full cursor-pointer appearance-none pr-10 transition ${Icon ? 'pl-10' : 'pl-4'} ${base} ${className}`}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 size-4 text-slate-500" aria-hidden="true" />
    </span>
  )
}

/** "Official" tag for replies from admins and field workers. */
export function RoleTag({ role }: { role: 'resident' | 'admin' | 'worker' }) {
  if (role === 'resident') return null
  return (
    <span className="inline-flex items-center rounded-full bg-brand-50 px-2 py-0.5 text-[0.6875rem] font-semibold text-brand-800">
      {role === 'admin' ? 'Official · Admin' : 'Official · Field crew'}
    </span>
  )
}
