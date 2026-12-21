import type { ReactNode } from 'react'
import { Card } from '../../components/ui'

/** Change against the previous period. The arrow and sign carry the direction; green or red says whether it is good news. */
export function Delta({ change, goodWhenUp = true, vs }: { change: number | null | undefined; goodWhenUp?: boolean; vs: string }) {
  if (change === null || change === undefined) return <span className="text-sm text-slate-500">No earlier data</span>
  const up = change >= 0
  const good = up === goodWhenUp
  return (
    <span className="text-sm text-slate-600">
      <span className={`font-bold ${Math.abs(change) < 0.5 ? 'text-slate-600' : good ? 'text-brand-700' : 'text-red-700'}`}>
        {up ? '▲' : '▼'} {up ? '+' : '−'}
        {Math.abs(change) >= 10 ? Math.round(Math.abs(change)) : Math.abs(change).toFixed(1)}%
      </span>{' '}
      {vs}
    </span>
  )
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'bad' }) {
  return (
    <Card>
      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-1 font-display text-2xl font-extrabold ${tone === 'bad' ? 'text-red-700' : tone === 'good' ? 'text-brand-700' : 'text-ink'}`}>{value}</p>
      {sub && <div className="mt-0.5 text-sm text-slate-600">{sub}</div>}
    </Card>
  )
}

/** Page heading used across the console. */
export function Page({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.65rem] font-extrabold leading-tight text-ink">{title}</h1>
          {subtitle && <p className="mt-1 max-w-2xl text-slate-600">{subtitle}</p>}
        </div>
        {actions}
      </div>
      {children}
    </div>
  )
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-white">
      <table className="w-full min-w-max border-collapse text-left text-sm">{children}</table>
    </div>
  )
}
export const Th = ({ children, right }: { children?: ReactNode; right?: boolean }) => (
  <th className={`whitespace-nowrap border-b border-line bg-paper px-3 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 ${right ? 'text-right' : ''}`}>{children}</th>
)
export const Td = ({ children, right, className = '' }: { children?: ReactNode; right?: boolean; className?: string }) => (
  <td className={`whitespace-nowrap border-b border-line/70 px-3 py-2.5 align-middle ${right ? 'text-right tabular-nums' : ''} ${className}`}>{children}</td>
)

const STATUS_STYLE: Record<string, string> = {
  success: 'bg-green-100 text-green-900',
  pending: 'bg-amber-100 text-amber-900',
  failed: 'bg-red-100 text-red-900',
}
export const PayStatus = ({ status }: { status: string }) => (
  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLE[status] ?? 'bg-slate-100 text-slate-700'}`}>{status}</span>
)

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
      <span>
        {total === 0 ? 'Nothing here yet' : `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total}`}
      </span>
      <span className="flex gap-2">
        <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="min-h-10 rounded-lg border border-line bg-white px-3 font-semibold disabled:opacity-40">
          Previous
        </button>
        <button disabled={page >= pages} onClick={() => onPage(page + 1)} className="min-h-10 rounded-lg border border-line bg-white px-3 font-semibold disabled:opacity-40">
          Next
        </button>
      </span>
    </div>
  )
}
