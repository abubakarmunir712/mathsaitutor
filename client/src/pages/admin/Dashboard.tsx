import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { api, errorMessage } from '../../lib/api'
import { ErrorState, PageSkeleton } from '../../components/ui'
import { ChartCard, ColumnChart, HBars, LineChart } from './charts'
import { COLORS, FEATURE_LABEL, naira, num, shortDay } from './format'
import { Delta, Page, Stat } from './shared'

interface Stat6 {
  value: number
  prev: number
  change?: number | null
}
interface Overview {
  days: number
  usdToNgn: number
  stats: { revenue: Stat6 & { payments: number }; aiCost: Stat6; margin: Stat6; newStudents: Stat6; activeStudents: Stat6; requests: Stat6 }
  totals: { students: number; suspended: number; creditsHeld: number; pendingPayments: number; contentBuildCostUsd: number; tokens: number }
  credits: { sold: number; spent: number; bonus: number; adjusted: number }
  paymentStatus: Record<'success' | 'pending' | 'failed', number>
  series: { day: string; revenueNgn: number; aiCostNgn: number; requests: number; signups: number }[]
  byFeature: { feature: string; calls: number; inputTokens: number; outputTokens: number; costNgn: number }[]
  topStudents: { id: string; name: string; email: string; requests: number; tokens: number; costNgn: number; paidNgn: number }[]
}

const RANGES = [7, 30, 90]

export default function Dashboard() {
  const [days, setDays] = useState(30)
  const q = useQuery({
    queryKey: ['admin', 'overview', days],
    queryFn: () => api<Overview>(`/admin/overview?days=${days}`),
    placeholderData: (prev) => prev,
  })
  if (q.isPending) return <PageSkeleton />
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const d = q.data
  const busy = q.isPlaceholderData
  const vs = `vs previous ${d.days} days`
  const s = d.stats
  const money = (n: number) => naira(n)
  const rangePicker = (
    <div role="radiogroup" aria-label="Time range" className="inline-flex rounded-xl border border-line bg-white p-1">
      {RANGES.map((r) => (
        <button
          key={r}
          role="radio"
          aria-checked={days === r}
          onClick={() => setDays(r)}
          className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${days === r ? 'bg-ink text-white' : 'text-slate-600 hover:bg-paper'}`}
        >
          Last {r} days
        </button>
      ))}
    </div>
  )
  return (
    <Page title="Dashboard" subtitle="Money in, AI cost out, and how students are using the app." actions={rangePicker}>
      <div className={`space-y-5 transition-opacity ${busy ? 'opacity-60' : ''}`}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Stat label="Revenue" value={money(s.revenue.value)} sub={<Delta change={s.revenue.change} vs={vs} />} />
          <Stat label="AI cost" value={money(s.aiCost.value)} sub={<Delta change={s.aiCost.change} goodWhenUp={false} vs={vs} />} />
          <Stat label="Revenue less AI cost" value={money(s.margin.value)} tone={s.margin.value >= 0 ? 'good' : 'bad'} sub="before Paystack fees" />
          <Stat label="New students" value={num(s.newStudents.value)} sub={<Delta change={s.newStudents.change} vs={vs} />} />
          <Stat label="Active students" value={num(s.activeStudents.value)} sub={<Delta change={s.activeStudents.change} vs={vs} />} />
          <Stat label="AI requests" value={num(s.requests.value)} sub={<Delta change={s.requests.change} vs={vs} />} />
        </div>

        <ChartCard
          title="Revenue and AI cost"
          subtitle="Naira per day. What students paid, against what the AI cost you."
          legend={[
            { label: 'Revenue', color: COLORS.revenue },
            { label: 'AI cost', color: COLORS.cost },
          ]}
          table={{ columns: ['Day', 'Revenue', 'AI cost'], rows: d.series.map((r) => [shortDay(r.day), money(r.revenueNgn), money(r.aiCostNgn)]) }}
        >
          <LineChart
            data={d.series}
            fmt={(n) => (n >= 1000 ? `₦${num(Math.round(n / 100) / 10)}k` : naira(n))}
            series={[
              { key: 'revenueNgn', label: 'Revenue', color: COLORS.revenue },
              { key: 'aiCostNgn', label: 'AI cost', color: COLORS.cost },
            ]}
          />
        </ChartCard>

        <div className="grid gap-5 lg:grid-cols-2">
          <ChartCard title="New students" subtitle="Sign-ups per day" table={{ columns: ['Day', 'New students'], rows: d.series.map((r) => [shortDay(r.day), r.signups]) }}>
            <ColumnChart data={d.series} valueKey="signups" label="New students" integer color={COLORS.students} fmt={(n) => num(Math.round(n * 10) / 10)} />
          </ChartCard>
          <ChartCard title="AI requests" subtitle="Tutor questions and work checks per day" table={{ columns: ['Day', 'Requests'], rows: d.series.map((r) => [shortDay(r.day), r.requests]) }}>
            <ColumnChart data={d.series} valueKey="requests" label="AI requests" integer color={COLORS.cost} fmt={(n) => num(Math.round(n * 10) / 10)} />
          </ChartCard>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <ChartCard
            title="AI cost by feature"
            subtitle="Naira over the period"
            table={{ columns: ['Feature', 'Requests', 'Tokens', 'AI cost'], rows: d.byFeature.map((f) => [FEATURE_LABEL[f.feature] ?? f.feature, num(f.calls), num(f.inputTokens + f.outputTokens), money(f.costNgn)]) }}
          >
            <HBars
              color={COLORS.cost}
              fmt={money}
              rows={d.byFeature.map((f) => ({ id: f.feature, label: FEATURE_LABEL[f.feature] ?? f.feature, value: f.costNgn, detail: `${num(f.calls)} requests · ${num(f.inputTokens + f.outputTokens)} tokens` }))}
            />
          </ChartCard>
          <ChartCard
            title="Students using the most AI"
            subtitle="Naira of AI cost over the period"
            table={{ columns: ['Student', 'Requests', 'AI cost', 'Paid (all time)'], rows: d.topStudents.map((t) => [t.name, num(t.requests), money(t.costNgn), money(t.paidNgn)]) }}
          >
            <HBars
              color={COLORS.cost}
              fmt={money}
              rows={d.topStudents.map((t) => ({ id: t.id, label: t.name, value: t.costNgn, to: `/admin/students/${t.id}`, detail: `${num(t.requests)} requests · paid ${money(t.paidNgn)}` }))}
            />
          </ChartCard>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Credits sold" value={num(d.credits.sold)} sub="in this period" />
          <Stat label="Credits used" value={num(d.credits.spent)} sub="tutor and checker, this period" />
          <Stat label="Credits given free" value={num(d.credits.bonus + Math.max(0, d.credits.adjusted))} sub="sign-up bonus and admin grants" />
          <Stat label="Credits held now" value={num(d.totals.creditsHeld)} sub={`across ${num(d.totals.students)} students`} />
        </div>

        <div className="grid gap-3 lg:grid-cols-3">
          <Link to="/admin/payments" className="block">
            <Stat
              label="Payments started"
              value={num(d.paymentStatus.success + d.paymentStatus.pending + d.paymentStatus.failed)}
              sub={`${d.paymentStatus.success} paid · ${d.paymentStatus.pending} pending · ${d.paymentStatus.failed} failed`}
            />
          </Link>
          <Link to="/admin/payments?status=pending" className="block">
            <Stat label="Pending payments" value={d.totals.pendingPayments} tone={d.totals.pendingPayments ? 'bad' : undefined} sub="Open to re-check them with Paystack" />
          </Link>
          <Link to="/admin/students?filter=suspended" className="block">
            <Stat label="Suspended accounts" value={d.totals.suspended} sub={`Content generation so far cost $${d.totals.contentBuildCostUsd.toFixed(2)}, not counted above`} />
          </Link>
        </div>
      </div>
    </Page>
  )
}
