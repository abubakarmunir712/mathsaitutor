import { lazy, Suspense, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { Icon } from '../components/Icon'
import { Card, ErrorState, LinkButton, PageHeader, PageSkeleton, Skeleton, StatusBadge } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { useMe } from '../lib/auth'
import { t } from '../lib/strings'
import { useHistory, useSummary, type HistoryPoint, type TopicStat } from '../lib/progress'

const ScoreChart = lazy(() => import('../components/ScoreChart'))

export default function Progress() {
  const summary = useSummary()
  const history = useHistory()
  if (summary.isPending) return <PageSkeleton />
  if (summary.isError) return <ErrorState message={errorMessage(summary.error)} onRetry={() => summary.refetch()} />
  const s = summary.data
  const tested = s.strengths.length + s.developing.length + s.weaknesses.length > 0

  return (
    <div className="space-y-4">
      <PageHeader title="Your progress" />
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Credits" value={s.credits} />
        <Stat label="Tests taken" value={s.testsTaken} />
        <Stat label="Lessons done" value={s.lessonsCompleted} />
      </div>

      {!tested ? (
        <Card className="space-y-3 text-center">
          <p className="text-slate-700">Take the diagnostic test to see your strengths and weaknesses here.</p>
          <LinkButton to="/diagnostic">Start the diagnostic test</LinkButton>
        </Card>
      ) : (
        <>
          <Card>
            <h2 className="font-bold">Scores over time</h2>
            <p className="mb-2 text-sm text-slate-600">Each dot is a diagnostic test or retest.</p>
            {history.isPending ? (
              <Skeleton className="h-56" />
            ) : history.isError ? (
              <ErrorState message={errorMessage(history.error)} onRetry={() => history.refetch()} />
            ) : history.data.length < 2 ? (
              <p className="py-6 text-center text-slate-600">Take a retest to start seeing your improvement here.</p>
            ) : (
              <>
                <Suspense fallback={<Skeleton className="h-56" />}>
                  <ScoreChart points={history.data.slice(-20)} />
                </Suspense>
                <HistoryTable points={history.data} />
              </>
            )}
          </Card>
          <TopicList title="Needs work" topics={s.weaknesses} empty="No weak topics. Great!" />
          <TopicList title="Developing" topics={s.developing} />
          <TopicList title="Strong" topics={s.strengths} empty="Keep practising — your strong topics will show here." />
        </>
      )}
      <Account />
    </div>
  )
}

function Account() {
  const { data: me } = useMe()
  const qc = useQueryClient()
  const navigate = useNavigate()
  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined)
    qc.clear()
    navigate('/', { replace: true })
  }
  return (
    <Card className="space-y-2">
      <p className="text-sm text-slate-600">
        Logged in as <strong className="text-slate-900">{me?.name}</strong> ({me?.email}) · {me?.classLevel}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link to="/credits" className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-brand-800 hover:bg-brand-50">Credits &amp; top up</Link>
        <Link to="/privacy" className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-brand-800 hover:bg-brand-50">Privacy</Link>
        <button onClick={logout} className="flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-red-700 hover:bg-red-50">
          <Icon name="logout" className="h-5 w-5" /> {t.auth.logout}
        </button>
      </div>
    </Card>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm">
      <span className="block text-2xl font-extrabold text-slate-900">{value}</span>
      <span className="text-xs text-slate-600">{label}</span>
    </div>
  )
}

/** Same data as the chart, as text — and the place to see per-topic score changes. */
function HistoryTable({ points }: { points: HistoryPoint[] }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-2">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="min-h-11 text-sm font-semibold text-brand-800">
        {open ? 'Hide details' : 'Show as a list'}
      </button>
      {open && (
        <ul className="divide-y divide-slate-100 text-sm">
          {[...points].reverse().map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 py-2">
              <span className="min-w-0">
                <span className="block truncate font-medium">{p.kind === 'diagnostic' ? 'Diagnostic test' : p.topic?.title}</span>
                <span className="text-xs text-slate-500">{new Date(p.date).toLocaleDateString()}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="font-semibold">{Math.round(p.percent * 100)}%</span>
                {p.scoreBefore !== null && p.scoreAfter !== null && (
                  <span className="block text-xs text-slate-600">
                    topic {Math.round(p.scoreBefore * 100)}% → {Math.round(p.scoreAfter * 100)}%
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function TopicList({ title, topics, empty }: { title: string; topics: TopicStat[]; empty?: string }) {
  if (!topics.length && !empty) return null
  return (
    <Card>
      <h2 className="mb-1 font-bold">{title}</h2>
      {topics.length ? (
        <ul className="divide-y divide-slate-100">
          {topics.map((t) => (
            <li key={t.slug}>
              <Link to={`/topics/${t.slug}`} className="flex min-h-14 items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="block font-medium">{t.title}</span>
                  <span className="text-xs text-slate-500">
                    {Math.round(t.score * 100)}% · {t.correct} of {t.attempts} right
                  </span>
                </span>
                <StatusBadge status={t.status} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-600">{empty}</p>
      )}
    </Card>
  )
}
