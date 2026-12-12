import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router'
import { t } from '../lib/strings'
import { Icon } from './Icon'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand-700 text-white shadow-[0_2px_0_0_var(--color-brand-900)] hover:bg-brand-800 active:translate-y-px active:shadow-none disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none',
  secondary: 'bg-white text-brand-800 border-2 border-brand-200 hover:border-brand-500 disabled:text-slate-400',
  ghost: 'text-brand-800 hover:bg-brand-50',
  danger: 'bg-red-600 text-white hover:bg-red-700',
}

export const buttonClass = (variant: Variant = 'primary', full = true) =>
  `inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold transition-colors disabled:cursor-not-allowed ${full ? 'w-full' : ''} ${VARIANTS[variant]}`

export function Button({
  variant = 'primary',
  full = true,
  loading,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; full?: boolean; loading?: boolean }) {
  return (
    <button {...props} disabled={props.disabled || loading} className={`${buttonClass(variant, full)} ${className}`}>
      {loading && <Spinner className="h-5 w-5" />}
      {children}
    </button>
  )
}

export function LinkButton({ to, variant = 'primary', full = true, children }: { to: string; variant?: Variant; full?: boolean; children: ReactNode }) {
  return (
    <Link to={to} className={buttonClass(variant, full)}>
      {children}
    </Link>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  // Defaults only apply when the caller doesn't set its own background or border colour.
  const bg = /(^|\s)!?bg-/.test(className) ? '' : 'bg-white'
  const border = /(^|\s)!?border-(?!dashed|2\b)[a-z]/.test(className) ? '' : 'border-line'
  return <div className={`rounded-2xl border ${border} ${bg} p-4 shadow-[0_1px_2px_rgb(20_33_61/0.04)] ${className}`}>{children}</div>
}

export function Spinner({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

export function Skeleton({ className = 'h-20' }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-slate-200 ${className}`} aria-hidden="true" />
}

export function PageSkeleton() {
  return (
    <div className="space-y-3 p-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-1/2" />
      <Skeleton className="h-28" />
      <Skeleton className="h-20" />
      <Skeleton className="h-20" />
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <Card className="border-red-200 bg-red-50 text-center">
      <p className="mb-3 text-red-800">{message ?? t.errors.generic}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          <Icon name="refresh" className="h-5 w-5" /> {t.errors.retry}
        </Button>
      )}
    </Card>
  )
}

export function Alert({ kind = 'info', children }: { kind?: 'info' | 'error' | 'success' | 'warn'; children: ReactNode }) {
  const styles = {
    info: 'bg-brand-50 border-brand-200 text-brand-900',
    error: 'bg-red-50 border-red-200 text-red-800',
    success: 'bg-green-50 border-green-200 text-green-800',
    warn: 'bg-amber-50 border-amber-200 text-amber-900',
  }[kind]
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-xl border p-3 text-sm ${styles}`}>
      {children}
    </div>
  )
}

export type Status = 'weak' | 'developing' | 'strong' | 'untested'

const STATUS_STYLE: Record<Status, { cls: string; icon: string }> = {
  weak: { cls: 'bg-red-100 text-red-800', icon: '!' },
  developing: { cls: 'bg-amber-100 text-amber-900', icon: '~' },
  strong: { cls: 'bg-green-100 text-green-800', icon: '✓' },
  untested: { cls: 'bg-slate-100 text-slate-700', icon: '?' },
}

/** Status is always shown as colour + symbol + text, never colour alone. */
export function StatusBadge({ status }: { status: Status }) {
  const s = STATUS_STYLE[status]
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${s.cls}`}>
      <span aria-hidden="true">{s.icon}</span>
      {t.status[status]}
    </span>
  )
}

export function PageHeader({ title, subtitle, back }: { title: string; subtitle?: string; back?: string }) {
  return (
    <div className="mb-4">
      {back && (
        <Link to={back} className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand-800">
          <Icon name="back" className="h-4 w-4" /> Back
        </Link>
      )}
      <h1 className="font-display text-[1.65rem] font-extrabold leading-tight text-ink">{title}</h1>
      {subtitle && <p className="mt-1 text-slate-600">{subtitle}</p>}
    </div>
  )
}

export function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-sm text-red-700">{error}</span>}
    </label>
  )
}

export const inputClass =
  'block w-full min-h-12 rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100'
