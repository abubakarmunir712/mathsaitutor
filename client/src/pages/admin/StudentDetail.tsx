import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { api, errorMessage } from '../../lib/api'
import { Alert, Button, Card, ErrorState, Field, inputClass, PageSkeleton, StatusBadge, type Status } from '../../components/ui'
import { Page, PayStatus, Stat, Table, Td, Th } from './shared'
import { ChartCard, ColumnChart } from './charts'
import { ACTION_LABEL, COLORS, FEATURE_LABEL, day, dayTime, naira, num, shortDay, usd } from './format'

interface Detail {
  profile: { id: string; name: string; email: string; classLevel: string | null; credits: number; joined: string; suspendedAt: string | null }
  money: { paidNgn: number; aiCostUsd: number; aiCostNgn: number; usdToNgn: number }
  activity: { lessonsCompleted: number; diagnostics: number; retests: number; mocks: number; tutorChats: number; checks: number }
  dailyUsage: { day: string; aiCostNgn: number; requests: number }[]
  adminTrail: { id: string; action: string; detail: string; admin: string; createdAt: string }[]
  payments: { id: string; reference: string; package: string; credits: number; amountNgn: number; status: string; paidAt: string | null; createdAt: string }[]
  ledger: { id: string; type: string; amount: number; balanceAfter: number; note: string | null; createdAt: string }[]
  usageByFeature: { feature: string; calls: number; inputTokens: number; outputTokens: number; costUsd: number }[]
  recentUsage: { id: string; feature: string; model: string; inputTokens: number; outputTokens: number; costUsd: number; success: boolean; createdAt: string }[]
  mastery: { topic: string; status: Status; score: number; attempts: number }[]
}

const TX_LABEL: Record<string, string> = {
  signup_bonus: 'Welcome bonus',
  purchase: 'Bought credits',
  spend_tutor: 'Tutor question',
  spend_checker: 'Work check',
  refund: 'Refund',
  admin_adjust: 'Admin adjustment',
}

export default function AdminStudentDetail() {
  const { id } = useParams()
  const q = useQuery({ queryKey: ['admin', 'student', id], queryFn: () => api<Detail>(`/admin/students/${id}`) })
  if (q.isPending) return <PageSkeleton />
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const d = q.data
  const net = d.money.paidNgn - d.money.aiCostNgn
  return (
    <Page
      title={d.profile.name}
      subtitle={`${d.profile.email} · ${d.profile.classLevel ?? 'No class'} · joined ${day(d.profile.joined)}`}
      actions={
        <Link to="/admin/students" className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-brand-800 hover:bg-brand-50">
          ← All students
        </Link>
      }
    >
      {d.profile.suspendedAt && <Alert kind="error">This account is suspended since {day(d.profile.suspendedAt)}. The student cannot sign in or use the app.</Alert>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Credits left" value={num(d.profile.credits)} />
        <Stat label="Paid" value={naira(d.money.paidNgn)} sub={`${d.payments.filter((p) => p.status === 'success').length} successful payments`} />
        <Stat label="AI cost" value={naira(d.money.aiCostNgn)} sub={usd(d.money.aiCostUsd)} />
        <Stat label="Paid less AI cost" value={naira(net)} tone={net >= 0 ? 'good' : 'bad'} sub="before Paystack fees" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-display text-lg font-bold">Activity</h2>
          <dl className="grid grid-cols-3 gap-3 text-center">
            {[
              ['Lessons done', d.activity.lessonsCompleted],
              ['Diagnostics', d.activity.diagnostics],
              ['Retests', d.activity.retests],
              ['Mock exams', d.activity.mocks],
              ['Tutor chats', d.activity.tutorChats],
              ['Work checks', d.activity.checks],
            ].map(([label, n]) => (
              <div key={label}>
                <dd className="font-display text-xl font-extrabold">{n}</dd>
                <dt className="text-xs text-slate-500">{label}</dt>
              </div>
            ))}
          </dl>
        </Card>
        <AdjustCredits studentId={d.profile.id} suspended={!!d.profile.suspendedAt} />
      </div>

      <ChartCard
        title="AI cost, last 30 days"
        subtitle="Naira per day"
        table={{ columns: ['Day', 'Requests', 'AI cost'], rows: d.dailyUsage.map((r) => [shortDay(r.day), r.requests, naira(r.aiCostNgn)]) }}
      >
        <ColumnChart data={d.dailyUsage} valueKey="aiCostNgn" label="AI cost" color={COLORS.cost} fmt={(n) => naira(Math.round(n * 100) / 100)} height={170} />
      </ChartCard>

      <section>
        <h2 className="mb-2 font-display text-lg font-bold">Payment history</h2>
        <Table>
          <thead>
            <tr>
              <Th>Started</Th>
              <Th>Bundle</Th>
              <Th right>Credits</Th>
              <Th right>Amount</Th>
              <Th>Status</Th>
              <Th>Paid</Th>
              <Th>Reference</Th>
            </tr>
          </thead>
          <tbody>
            {d.payments.map((p) => (
              <tr key={p.id}>
                <Td>{dayTime(p.createdAt)}</Td>
                <Td>{p.package}</Td>
                <Td right>{num(p.credits)}</Td>
                <Td right>{naira(p.amountNgn)}</Td>
                <Td>
                  <PayStatus status={p.status} />
                </Td>
                <Td>{dayTime(p.paidAt)}</Td>
                <Td className="font-mono text-xs text-slate-500">{p.reference}</Td>
              </tr>
            ))}
            {d.payments.length === 0 && (
              <tr>
                <Td className="text-slate-500">No payments yet.</Td>
              </tr>
            )}
          </tbody>
        </Table>
      </section>

      <section>
        <h2 className="mb-2 font-display text-lg font-bold">AI usage</h2>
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
            {d.usageByFeature.map((f) => (
              <tr key={f.feature}>
                <Td>{FEATURE_LABEL[f.feature] ?? f.feature}</Td>
                <Td right>{num(f.calls)}</Td>
                <Td right>{num(f.inputTokens)}</Td>
                <Td right>{num(f.outputTokens)}</Td>
                <Td right>{usd(f.costUsd)}</Td>
                <Td right>{naira(f.costUsd * d.money.usdToNgn)}</Td>
              </tr>
            ))}
            {d.usageByFeature.length === 0 && (
              <tr>
                <Td className="text-slate-500">No AI use yet.</Td>
              </tr>
            )}
          </tbody>
        </Table>
        {d.recentUsage.length > 0 && (
          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-brand-800">Last {d.recentUsage.length} requests</summary>
            <Table>
              <thead>
                <tr>
                  <Th>When</Th>
                  <Th>Feature</Th>
                  <Th>Model</Th>
                  <Th right>Input</Th>
                  <Th right>Output</Th>
                  <Th right>Cost</Th>
                  <Th>Result</Th>
                </tr>
              </thead>
              <tbody>
                {d.recentUsage.map((r) => (
                  <tr key={r.id}>
                    <Td>{dayTime(r.createdAt)}</Td>
                    <Td>{FEATURE_LABEL[r.feature] ?? r.feature}</Td>
                    <Td className="font-mono text-xs">{r.model}</Td>
                    <Td right>{num(r.inputTokens)}</Td>
                    <Td right>{num(r.outputTokens)}</Td>
                    <Td right>{usd(r.costUsd)}</Td>
                    <Td>{r.success ? 'ok' : 'failed'}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </details>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-display text-lg font-bold">Credit history</h2>
        <Table>
          <thead>
            <tr>
              <Th>When</Th>
              <Th>What</Th>
              <Th right>Credits</Th>
              <Th right>Balance after</Th>
              <Th>Note</Th>
            </tr>
          </thead>
          <tbody>
            {d.ledger.map((t) => (
              <tr key={t.id}>
                <Td>{dayTime(t.createdAt)}</Td>
                <Td>{TX_LABEL[t.type] ?? t.type}</Td>
                <Td right className={t.amount < 0 ? 'text-red-700' : 'text-brand-700'}>
                  {t.amount > 0 ? `+${t.amount}` : t.amount}
                </Td>
                <Td right>{t.balanceAfter}</Td>
                <Td className="max-w-xs truncate text-slate-600">{t.note ?? ''}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </section>

      <section>
        <h2 className="mb-2 font-display text-lg font-bold">Topic mastery</h2>
        {d.mastery.length === 0 ? (
          <p className="text-slate-600">No tests taken yet.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {d.mastery.map((m) => (
              <Card key={m.topic} className="flex items-center justify-between gap-3 !p-3">
                <span className="min-w-0 truncate font-semibold">{m.topic}</span>
                <span className="flex shrink-0 items-center gap-2 text-sm text-slate-600">
                  {Math.round(m.score * 100)}% <StatusBadge status={m.status} />
                </span>
              </Card>
            ))}
          </div>
        )}
      </section>

      {d.adminTrail.length > 0 && (
        <section>
          <h2 className="mb-2 font-display text-lg font-bold">Admin actions on this account</h2>
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Action</Th>
                <Th>Details</Th>
                <Th>By</Th>
              </tr>
            </thead>
            <tbody>
              {d.adminTrail.map((a) => (
                <tr key={a.id}>
                  <Td>{dayTime(a.createdAt)}</Td>
                  <Td>{ACTION_LABEL[a.action] ?? a.action}</Td>
                  <Td className="max-w-md truncate text-slate-600">{a.detail}</Td>
                  <Td>{a.admin}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </section>
      )}
    </Page>
  )
}


function AdjustCredits({ studentId, suspended }: { studentId: string; suspended: boolean }) {
  const qc = useQueryClient()
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [pw, setPw] = useState('')
  const [done, setDone] = useState<string | null>(null)
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] })
  const adjust = useMutation({
    mutationFn: () => api<{ balance: number }>(`/admin/students/${studentId}/credits`, { method: 'POST', json: { amount: Number(amount), note } }),
    onSuccess: (r) => {
      setDone(`Done. Balance is now ${r.balance} credits.`)
      setAmount('')
      setNote('')
      refresh()
    },
  })
  const reset = useMutation({
    mutationFn: () => api(`/admin/students/${studentId}/password`, { method: 'POST', json: { password: pw } }),
    onSuccess: () => {
      setDone('Password changed. Tell the student their new password.')
      setPw('')
    },
  })
  const suspend = useMutation({
    mutationFn: () => api(`/admin/students/${studentId}/suspend`, { method: 'POST', json: { suspended: !suspended, reason: '' } }),
    onSuccess: () => {
      setDone(suspended ? 'Account reinstated.' : 'Account suspended. The student is signed out of everything.')
      refresh()
    },
  })
  const onAdjust = (e: FormEvent) => {
    e.preventDefault()
    setDone(null)
    adjust.mutate()
  }
  const onReset = (e: FormEvent) => {
    e.preventDefault()
    setDone(null)
    reset.mutate()
  }
  const error = adjust.error ?? reset.error ?? suspend.error
  return (
    <Card className="space-y-4">
      <h2 className="font-display text-lg font-bold">Admin actions</h2>
      <form onSubmit={onAdjust} className="space-y-2">
        <div className="grid grid-cols-3 gap-2">
          <Field label="Credits" hint="Use − to remove">
            <input className={inputClass} type="number" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </Field>
          <div className="col-span-2">
            <Field label="Reason">
              <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Scholarship" required minLength={2} maxLength={120} />
            </Field>
          </div>
        </div>
        <Button type="submit" full={false} loading={adjust.isPending} disabled={!Number(amount)}>
          Change credits
        </Button>
      </form>
      <form onSubmit={onReset} className="flex items-start gap-2 border-t border-line pt-3">
        <div className="flex-1">
          <Field label="New password" hint="At least 6 characters">
            <input className={inputClass} type="text" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} minLength={6} maxLength={100} />
          </Field>
        </div>
        <div className="mt-6">
          <Button type="submit" variant="secondary" full={false} loading={reset.isPending} disabled={pw.length < 6}>
            Reset
          </Button>
        </div>
      </form>
      <div className="border-t border-line pt-3">
        <Button type="button" variant={suspended ? 'secondary' : 'danger'} full={false} loading={suspend.isPending} onClick={() => suspend.mutate()}>
          {suspended ? 'Reinstate account' : 'Suspend account'}
        </Button>
      </div>
      {done && <Alert kind="success">{done}</Alert>}
      {error && <Alert kind="error">{errorMessage(error)}</Alert>}
    </Card>
  )
}
