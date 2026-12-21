import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api, errorMessage } from '../../lib/api'
import { ErrorState, PageHeader, PageSkeleton } from '../../components/ui'
import { AdminTabs, Stat, Table, Td, Th } from './shared'
import { FEATURE_LABEL, naira, num, usd } from './format'

interface Overview {
  students: { total: number; new30d: number; active30d: number }
  revenue: { totalNgn: number; last30dNgn: number; payments: number; pending: number }
  credits: { sold: number; spent: number }
  ai: {
    last30d: { calls: number; inputTokens: number; outputTokens: number; costUsd: number; costNgn: number }
    allTimeCostUsd: number
    contentBuildCostUsd: number
    marginNgn30d: number
    usdToNgn: number
    byFeature: { feature: string; calls: number; inputTokens: number; outputTokens: number; costUsd: number }[]
    daily: { day: string; calls: number; costUsd: number }[]
  }
}

export default function AdminOverview() {
  const q = useQuery({ queryKey: ['admin', 'overview'], queryFn: () => api<Overview>('/admin/overview') })
  if (q.isPending) return <PageSkeleton />
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const d = q.data
  return (
    <div>
      <PageHeader title="Admin" subtitle="How the platform is doing over the last 30 days." />
      <AdminTabs />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Students" value={num(d.students.total)} sub={`${d.students.new30d} new · ${d.students.active30d} active`} />
        <Stat label="Revenue" value={naira(d.revenue.last30dNgn)} sub={`${naira(d.revenue.totalNgn)} all time · ${d.revenue.payments} payments`} />
        <Stat label="AI cost" value={naira(d.ai.last30d.costNgn)} sub={`${usd(d.ai.last30d.costUsd)} at ₦${num(d.ai.usdToNgn)}/$`} />
        <Stat label="Revenue less AI cost" value={naira(d.ai.marginNgn30d)} tone={d.ai.marginNgn30d >= 0 ? 'good' : 'bad'} sub="before Paystack fees" />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Credits sold" value={num(d.credits.sold)} sub="all time" />
        <Stat label="Credits used" value={num(d.credits.spent)} sub="tutor and checker, all time" />
        <Stat label="AI requests" value={num(d.ai.last30d.calls)} sub={`${num(d.ai.last30d.inputTokens + d.ai.last30d.outputTokens)} tokens`} />
        <Link to="/admin/payments?status=pending" className="block">
          <Stat label="Pending payments" value={d.revenue.pending} sub="started but not completed" tone={d.revenue.pending ? 'bad' : undefined} />
        </Link>
      </div>

      <h2 className="mb-2 mt-7 font-display text-lg font-bold">AI usage by feature</h2>
      <Table>
        <thead>
          <tr>
            <Th>Feature</Th>
            <Th right>Requests</Th>
            <Th right>Input tokens</Th>
            <Th right>Output tokens</Th>
            <Th right>Cost (USD)</Th>
            <Th right>Cost (₦)</Th>
          </tr>
        </thead>
        <tbody>
          {d.ai.byFeature.map((f) => (
            <tr key={f.feature}>
              <Td>{FEATURE_LABEL[f.feature] ?? f.feature}</Td>
              <Td right>{num(f.calls)}</Td>
              <Td right>{num(f.inputTokens)}</Td>
              <Td right>{num(f.outputTokens)}</Td>
              <Td right>{usd(f.costUsd)}</Td>
              <Td right>{naira(f.costUsd * d.ai.usdToNgn)}</Td>
            </tr>
          ))}
          {d.ai.byFeature.length === 0 && (
            <tr>
              <Td className="text-slate-500">No AI usage yet.</Td>
            </tr>
          )}
        </tbody>
      </Table>
      <p className="mt-2 text-sm text-slate-600">
        One-off lesson and question generation cost {usd(d.ai.contentBuildCostUsd)} in total and is not counted above.
      </p>

      <h2 className="mb-2 mt-7 font-display text-lg font-bold">Daily AI cost</h2>
      <DailyBars data={d.ai.daily} rate={d.ai.usdToNgn} />
    </div>
  )
}

function DailyBars({ data, rate }: { data: { day: string; calls: number; costUsd: number }[]; rate: number }) {
  if (data.length === 0) return <p className="text-slate-600">No usage in the last 30 days.</p>
  const max = Math.max(...data.map((x) => x.costUsd), 1e-9)
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <div className="flex h-36 items-end gap-1" role="img" aria-label="Bar chart of AI cost per day">
        {data.map((x) => (
          <div key={x.day} className="group relative flex h-full flex-1 items-end">
            <div className="w-full rounded-t bg-[#0b8a4a]" style={{ height: `${Math.max(3, (100 * x.costUsd) / max)}%` }} />
            <span className="pointer-events-none absolute -top-1 left-1/2 z-10 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-xs text-white group-hover:block">
              {x.day}: {naira(x.costUsd * rate)} · {x.calls} requests
            </span>
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-slate-500">
        <span>{data[0].day}</span>
        <span>Peak {naira(max * rate)}</span>
        <span>{data[data.length - 1].day}</span>
      </div>
    </div>
  )
}
