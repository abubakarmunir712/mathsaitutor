import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { HistoryPoint } from '../lib/progress'

// Validated against the light surface (chroma + 3:1 contrast).
const SERIES = '#0b8a4a'

const fmtDate = (d: string) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

/** Single series: score % per test over time. Lazy-loaded to keep recharts out of the main bundle. */
export default function ScoreChart({ points }: { points: HistoryPoint[] }) {
  const data = points.map((p, i) => ({
    i,
    date: fmtDate(p.date),
    score: Math.round(p.percent * 100),
    label: p.kind === 'diagnostic' ? 'Diagnostic test' : `Retest: ${p.topic?.title}`,
  }))
  return (
    <div className="h-56 w-full" role="img" aria-label={`Line chart of your last ${data.length} test scores`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="0" vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} interval="preserveStartEnd" minTickGap={16} />
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
          <Tooltip
            cursor={{ stroke: '#94a3b8', strokeWidth: 1 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const d = payload[0].payload as (typeof data)[number]
              return (
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow">
                  <p className="font-semibold text-slate-900">{d.score}%</p>
                  <p className="text-slate-600">{d.label}</p>
                  <p className="text-xs text-slate-500">{d.date}</p>
                </div>
              )
            }}
          />
          <Line type="monotone" dataKey="score" stroke={SERIES} strokeWidth={2} dot={{ r: 4, fill: SERIES, stroke: '#fff', strokeWidth: 2 }} activeDot={{ r: 6, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
