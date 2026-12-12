import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api } from '../lib/api'
import { useSummary } from '../lib/progress'
import { Icon } from './Icon'
import { Card, StatusBadge } from './ui'

interface ExamMini {
  readiness: number | null
  coverage: { tested: number; total: number }
  history: { correct: number; total: number }[]
}

/** Desktop side panel: credits, the next step, JAMB readiness and quick tools. */
export function RightRail() {
  const summary = useSummary()
  const jamb = useQuery({ queryKey: ['exams', 'jamb'], queryFn: () => api<ExamMini>('/exams/jamb') })
  const s = summary.data

  return (
    <>
      <Card className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sun-100 text-amber-900">
          <Icon name="coin" className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-2xl font-extrabold leading-none text-ink">{s?.credits ?? '–'}</p>
          <p className="text-sm text-slate-600">credits for AI help</p>
        </div>
        <Link to="/credits" className="rounded-xl px-3 py-2 text-sm font-bold text-brand-700 hover:bg-brand-50">Top up</Link>
      </Card>

      {s && (
        <Card className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-700">{s.diagnosticsTaken === 0 ? 'Start here' : 'Your next step'}</p>
          {s.diagnosticsTaken === 0 ? (
            <>
              <p className="font-display text-lg font-bold">Find your gaps</p>
              <p className="text-sm text-slate-600">A free 20-question test builds your personal learning path.</p>
              <Link to="/diagnostic" className="inline-flex items-center gap-1 text-sm font-bold text-brand-700">
                Start the test <Icon name="arrow" className="h-4 w-4" />
              </Link>
            </>
          ) : s.nextStep ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <p className="font-display text-lg font-bold leading-snug">{s.nextStep.title}</p>
                <StatusBadge status={s.nextStep.status} />
              </div>
              <Link
                to={s.nextStep.lesson && s.nextStep.nextAction === 'lesson' ? `/lessons/${s.nextStep.lesson.id}` : `/practice/${s.nextStep.slug}`}
                className="inline-flex items-center gap-1 text-sm font-bold text-brand-700"
              >
                {s.nextStep.nextAction === 'lesson' ? 'Study the lesson' : 'Practise it'} <Icon name="arrow" className="h-4 w-4" />
              </Link>
            </>
          ) : (
            <p className="text-sm text-slate-600">No weak topics right now. Keep practising!</p>
          )}
          <div className="grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
            <Mini value={s.testsTaken} label="Tests" />
            <Mini value={s.lessonsCompleted} label="Lessons" />
            <Mini value={s.strengths.length} label="Strong" />
          </div>
        </Card>
      )}

      <Link to="/exams/jamb" className="grid-ink block rounded-2xl p-4 text-white">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-wider text-sun-400">JAMB readiness</p>
          <Icon name="trophy" className="h-5 w-5 text-sun-400" />
        </div>
        <p className="mt-1 font-display text-3xl font-extrabold">{jamb.data?.readiness == null ? '—' : `${jamb.data.readiness}%`}</p>
        {jamb.data && (
          <>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-sun-400" style={{ width: `${(100 * jamb.data.coverage.tested) / Math.max(1, jamb.data.coverage.total)}%` }} />
            </div>
            <p className="mt-1 text-xs text-slate-300">
              {jamb.data.coverage.tested}/{jamb.data.coverage.total} topics tested · {jamb.data.history.length} mock{jamb.data.history.length === 1 ? '' : 's'} taken
            </p>
          </>
        )}
      </Link>

    </>
  )
}

function Mini({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <p className="font-display text-xl font-extrabold text-ink">{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  )
}
