import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Link } from 'react-router'

import { shortDay } from './format'

const GRID = '#e8e3d6'
const SURFACE = '#ffffff'

/** Round a maximum up to a clean axis value (1, 2, 2.5, 5 × 10ⁿ). */
function niceMax(v: number) {
  if (v <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  const f = v / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p
}

/** Axis maximum for counts: a whole-number step, so every gridline reads 0, 2, 4, 6... */
function niceCountMax(v: number) {
  const steps = [1, 10, 100, 1000, 10000].flatMap((m) => [1, 2, 3, 4, 5, 6, 8].map((b) => b * m)).sort((a, b) => a - b)
  return 4 * (steps.find((st) => st >= Math.max(v, 1) / 4) ?? Math.ceil(v / 4))
}

function useWidth(initial = 640) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(initial)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.floor(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

export interface TableView {
  columns: string[]
  rows: (string | number)[][]
}

/** A titled card around a chart, with its legend and a table view of the same numbers. */
export function ChartCard({ title, subtitle, legend, table, children, busy }: { title: string; subtitle?: string; legend?: { label: string; color: string }[]; table?: TableView; children: ReactNode; busy?: boolean }) {
  const [asTable, setAsTable] = useState(false)
  return (
    <section className={`rounded-2xl border border-line bg-white p-4 transition-opacity ${busy ? 'opacity-60' : ''}`}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-ink">{title}</h2>
          {subtitle && <p className="text-sm text-slate-600">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-3">
          {legend && legend.length > 1 && (
            <ul className="flex gap-3 text-sm text-slate-700">
              {legend.map((l) => (
                <li key={l.label} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: l.color }} aria-hidden />
                  {l.label}
                </li>
              ))}
            </ul>
          )}
          {table && (
            <button type="button" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable} className="min-h-9 rounded-lg px-2 text-sm font-semibold text-brand-800 hover:bg-brand-50">
              {asTable ? 'View chart' : 'View as table'}
            </button>
          )}
        </div>
      </div>
      {asTable && table ? (
        <div className="max-h-72 overflow-auto rounded-xl border border-line">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 bg-paper">
              <tr>
                {table.columns.map((c, i) => (
                  <th key={c} className={`px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-500 ${i ? 'text-right' : ''}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i} className="border-t border-line/70">
                  {r.map((c, j) => (
                    <td key={j} className={`px-3 py-1.5 ${j ? 'text-right tabular-nums' : ''}`}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  )
}

export const NoData = ({ children = 'Nothing to show for this period yet.' }: { children?: ReactNode }) => (
  <p className="flex h-40 items-center justify-center rounded-xl bg-paper text-sm text-slate-500">{children}</p>
)

interface Pt {
  day: string
  [k: string]: number | string
}

function Tooltip({ x, width, title, rows }: { x: number; width: number; title: string; rows: { label: string; value: string; color: string }[] }) {
  const left = Math.min(Math.max(x, 80), width - 80)
  return (
    <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-xs text-white shadow-lg" style={{ left }} role="status">
      <p className="mb-1 text-slate-300">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2 whitespace-nowrap">
          <span className="h-0.5 w-3 rounded" style={{ background: r.color }} aria-hidden />
          <strong className="text-sm font-bold">{r.value}</strong>
          <span className="text-slate-300">{r.label}</span>
        </p>
      ))}
    </div>
  )
}

const M = { l: 52, r: 14, t: 12, b: 26 }

/** One or two series over days, with a crosshair that snaps to the nearest day. Both series share one axis. */
export function LineChart({ data, series, fmt, height = 230 }: { data: Pt[]; series: { key: string; label: string; color: string }[]; fmt: (n: number) => string; height?: number }) {
  const [ref, w] = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  const n = data.length
  const max = niceMax(Math.max(0, ...data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0))))
  const iw = w - M.l - M.r
  const ih = height - M.t - M.b
  const x = (i: number) => M.l + (n <= 1 ? iw / 2 : (i * iw) / (n - 1))
  const y = (v: number) => M.t + ih - (v / max) * ih
  const ticks = [0, 1, 2, 3, 4].map((i) => (max * i) / 4)
  const labelIdx = [0, Math.floor((n - 1) / 2), n - 1].filter((v, i, a) => a.indexOf(v) === i)

  const at = (clientX: number, el: SVGSVGElement) => {
    const rel = clientX - el.getBoundingClientRect().left
    return Math.min(n - 1, Math.max(0, Math.round(((rel - M.l) / iw) * (n - 1))))
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? n) - 1))
    else if (e.key === 'ArrowRight') setHover((h) => Math.min(n - 1, (h ?? -1) + 1))
    else if (e.key === 'Escape') setHover(null)
    else return
    e.preventDefault()
  }
  const hd = hover !== null ? data[hover] : null
  return (
    <div ref={ref} className="relative" style={{ height }}>
      <svg
        width={w}
        height={height}
        tabIndex={0}
        role="img"
        aria-label={`${series.map((s) => s.label).join(' and ')} by day. Use the left and right arrow keys to read each day.`}
        className="block touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        onPointerMove={(e: PointerEvent<SVGSVGElement>) => setHover(at(e.clientX, e.currentTarget))}
        onPointerLeave={() => setHover(null)}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.l} x2={w - M.r} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
            <text x={M.l - 8} y={y(t) + 4} textAnchor="end" className="fill-slate-500 text-[11px]">
              {fmt(t)}
            </text>
          </g>
        ))}
        {labelIdx.map((i) => (
          <text key={i} x={x(i)} y={height - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="fill-slate-500 text-[11px]">
            {shortDay(data[i].day)}
          </text>
        ))}
        {series.length === 1 && n > 1 && (
          <path d={`M${x(0)},${y(0)} ${data.map((d, i) => `L${x(i)},${y(Number(d[series[0].key]) || 0)}`).join(' ')} L${x(n - 1)},${y(0)} Z`} fill={series[0].color} opacity={0.1} />
        )}
        {series.map((s) => (
          <path
            key={s.key}
            d={data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(Number(d[s.key]) || 0)}`).join(' ')}
            fill="none"
            stroke={s.color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={M.t} y2={M.t + ih} stroke="#94a3b8" strokeWidth={1} />}
        {series.map((s) => {
          const i = hover ?? n - 1
          return <circle key={s.key} cx={x(i)} cy={y(Number(data[i]?.[s.key]) || 0)} r={4} fill={s.color} stroke={SURFACE} strokeWidth={2} />
        })}
      </svg>
      {hd && <Tooltip x={x(hover!)} width={w} title={shortDay(hd.day)} rows={series.map((s) => ({ label: s.label, value: fmt(Number(hd[s.key]) || 0), color: s.color }))} />}
    </div>
  )
}

const topRounded = (x: number, y: number, w: number, h: number, r: number) => {
  const rr = Math.min(r, w / 2, h)
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`
}

/** One measure per day as columns: at most 24px wide, rounded only where the data ends. */
export function ColumnChart({ data, valueKey, label, color, fmt, height = 200, integer = false }: { data: Pt[]; valueKey: string; label: string; color: string; fmt: (n: number) => string; height?: number; integer?: boolean }) {
  const [ref, w] = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  const n = data.length
  const values = data.map((d) => Number(d[valueKey]) || 0)
  const max = integer ? niceCountMax(Math.max(0, ...values)) : niceMax(Math.max(0, ...values))
  const iw = w - M.l - M.r
  const ih = height - M.t - M.b
  const band = iw / n
  const bw = Math.min(24, band * 0.7)
  const y = (v: number) => M.t + ih - (v / max) * ih
  const ticks = [0, 1, 2, 3, 4].map((i) => (max * i) / 4)
  const peak = values.indexOf(Math.max(...values))
  const labelIdx = [0, Math.floor((n - 1) / 2), n - 1].filter((v, i, a) => a.indexOf(v) === i)
  const cx = (i: number) => M.l + band * i + band / 2
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? n) - 1))
    else if (e.key === 'ArrowRight') setHover((h) => Math.min(n - 1, (h ?? -1) + 1))
    else if (e.key === 'Escape') setHover(null)
    else return
    e.preventDefault()
  }
  return (
    <div ref={ref} className="relative" style={{ height }}>
      <svg
        width={w}
        height={height}
        tabIndex={0}
        role="img"
        aria-label={`${label} by day. Use the left and right arrow keys to read each day.`}
        className="block touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        onPointerLeave={() => setHover(null)}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.l} x2={w - M.r} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
            <text x={M.l - 8} y={y(t) + 4} textAnchor="end" className="fill-slate-500 text-[11px]">
              {fmt(t)}
            </text>
          </g>
        ))}
        {labelIdx.map((i) => (
          <text key={i} x={cx(i)} y={height - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="fill-slate-500 text-[11px]">
            {shortDay(data[i].day)}
          </text>
        ))}
        {values.map((v, i) =>
          v > 0 ? <path key={i} d={topRounded(cx(i) - bw / 2, y(v), bw, y(0) - y(v), 4)} fill={color} opacity={hover === null || hover === i ? 1 : 0.55} /> : null,
        )}
        {values[peak] > 0 && (
          <text x={Math.min(Math.max(cx(peak), M.l + 14), w - M.r - 14)} y={y(values[peak]) - 6} textAnchor="middle" className="fill-slate-700 text-[11px] font-semibold">
            {fmt(values[peak])}
          </text>
        )}
        {values.map((_, i) => (
          <rect key={i} x={M.l + band * i} y={M.t} width={band} height={ih} fill="transparent" onPointerMove={() => setHover(i)} />
        ))}
      </svg>
      {hover !== null && <Tooltip x={cx(hover)} width={w} title={shortDay(data[hover].day)} rows={[{ label, value: fmt(values[hover]), color }]} />}
    </div>
  )
}

export interface BarRow {
  id: string
  label: string
  value: number
  detail?: string
  to?: string
}

/** Ranked horizontal bars with the value at the tip; the label stays in ordinary text. */
export function HBars({ rows, color, fmt }: { rows: BarRow[]; color: string; fmt: (n: number) => string }) {
  const max = Math.max(...rows.map((r) => r.value), 1e-9)
  if (rows.length === 0) return <NoData />
  return (
    <ul className="space-y-1.5">
      {rows.map((r) => {
        const pct = Math.max(1.5, (r.value / max) * 78)
        const label = <span className="block w-32 shrink-0 truncate text-sm text-ink sm:w-44">{r.label}</span>
        return (
          <li key={r.id} className="group relative flex items-center gap-3" title={r.detail ? `${r.label}: ${fmt(r.value)} · ${r.detail}` : `${r.label}: ${fmt(r.value)}`}>
            {r.to ? (
              <Link to={r.to} className="shrink-0 hover:underline">
                {label}
              </Link>
            ) : (
              label
            )}
            <div className="relative h-6 flex-1">
              <div className="absolute inset-y-1 left-0 rounded-r-[4px] transition-[filter] group-hover:brightness-110" style={{ width: `${pct}%`, background: color }} />
              <span className="absolute top-1/2 -translate-y-1/2 pl-2 text-sm font-semibold tabular-nums text-ink" style={{ left: `${pct}%` }}>
                {fmt(r.value)}
              </span>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
