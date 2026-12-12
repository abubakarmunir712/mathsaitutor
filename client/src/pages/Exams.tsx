import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { Icon } from '../components/Icon'
import { QuestionCard } from '../components/QuestionCard'
import { ReviewList } from '../components/ReviewList'
import { TopicResultList } from '../components/TopicResultList'
import { Alert, Button, Card, ErrorState, LinkButton, PageHeader, PageSkeleton, StatusBadge, type Status } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import type { PublicQuestion, ReviewItem, TopicResult } from '../lib/types'

interface Overview {
  exam: string
  name: string
  fullName: string
  mockQuestions: number
  mockMinutes: number
  readiness: number | null
  coverage: { tested: number; total: number }
  strands: { strand: string; topics: { slug: string; title: string; classLevel: string; score: number | null; status: Status }[] }[]
  focus: { slug: string; title: string; score: number | null; status: Status }[]
  openMockId: string | null
  history: { id: string; correct: number; total: number; submittedAt: string }[]
}

const COMING_SOON = [
  { name: 'WAEC', fullName: 'WASSCE Mathematics' },
  { name: 'NECO', fullName: 'SSCE Mathematics' },
]

export function ExamsIndex() {
  return (
    <div className="space-y-4">
      <PageHeader title="Exam prep" subtitle="Timed mock exams, practice that targets your weak topics, and step-by-step solutions." />
      <Link to="/exams/jamb" className="block">
        <Card className="flex items-center gap-4 border-brand-200 hover:border-brand-500">
          <ExamBadge name="JAMB" />
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-bold text-ink">JAMB UTME Mathematics</p>
            <p className="text-sm text-slate-600">40 questions · 30 minutes · all 5 syllabus sections</p>
          </div>
          <Icon name="arrow" className="h-5 w-5 text-brand-700" />
        </Card>
      </Link>
      {COMING_SOON.map((e) => (
        <Card key={e.name} className="flex items-center gap-4 opacity-70">
          <ExamBadge name={e.name} muted />
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-bold text-ink">{e.name} {e.fullName}</p>
            <p className="text-sm text-slate-600">Coming soon</p>
          </div>
        </Card>
      ))}
    </div>
  )
}

function ExamBadge({ name, muted = false }: { name: string; muted?: boolean }) {
  return (
    <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl font-display text-sm font-extrabold ${muted ? 'bg-slate-100 text-slate-500' : 'bg-ink text-sun-400'}`}>
      {name}
    </span>
  )
}

export function ExamHub() {
  const { exam = 'jamb' } = useParams()
  const navigate = useNavigate()
  const overview = useQuery({ queryKey: ['exams', exam], queryFn: () => api<Overview>(`/exams/${exam}`) })
  const start = useMutation({
    mutationFn: () => api<{ id: string }>(`/exams/${exam}/mocks`, { method: 'POST' }),
    onSuccess: (m) => navigate(`/mocks/${m.id}`),
  })
  if (overview.isPending) return <PageSkeleton />
  if (overview.isError) return <ErrorState message={errorMessage(overview.error)} onRetry={() => overview.refetch()} />
  const o = overview.data
  const best = o.history.length ? Math.max(...o.history.map((h) => Math.round((100 * h.correct) / h.total))) : null

  return (
    <div className="space-y-4">
      <PageHeader title={o.fullName} back="/exams" />

      <Card className="overflow-hidden !border-ink !bg-ink p-0 text-white">
        <div className="space-y-3 p-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-sun-400">Your readiness</p>
              <p className="font-display text-4xl font-extrabold">{o.readiness === null ? '—' : `${o.readiness}%`}</p>
            </div>
            {best !== null && (
              <div className="text-right">
                <p className="text-xs text-slate-300">Best mock</p>
                <p className="font-display text-2xl font-bold">{best}%</p>
              </div>
            )}
          </div>
          <div>
            <div className="h-2 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-sun-400" style={{ width: `${(100 * o.coverage.tested) / o.coverage.total}%` }} />
            </div>
            <p className="mt-1 text-xs text-slate-300">
              {o.coverage.tested} of {o.coverage.total} syllabus topics tested{o.readiness === null ? ' — take a mock to find out where you stand.' : ''}
            </p>
          </div>
        </div>
        <div className="space-y-2 bg-white/5 p-4">
          <Button onClick={() => (o.openMockId ? navigate(`/mocks/${o.openMockId}`) : start.mutate())} loading={start.isPending} className="!bg-sun-400 !text-ink hover:!bg-amber-300">
            <Icon name="clock" className="h-5 w-5" /> {o.openMockId ? 'Continue your mock exam' : 'Start a timed mock exam'}
          </Button>
          <p className="text-center text-xs text-slate-300">{o.mockQuestions} questions · {o.mockMinutes} minutes · like the real UTME</p>
          {start.isError && <Alert kind="error">{errorMessage(start.error)}</Alert>}
        </div>
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="font-display text-lg font-bold">Practise your weak topics</h2>
          <p className="text-sm text-slate-600">Questions are picked from the topics you find hardest and get harder as you improve.</p>
        </div>
        {o.focus.length > 0 && (
          <ul className="space-y-1">
            {o.focus.map((f) => (
              <li key={f.slug}>
                <Link to={`/practice/${f.slug}?exam=${exam}`} className="flex min-h-12 items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 hover:bg-brand-50">
                  <span className="font-medium">{f.title}</span>
                  <StatusBadge status={f.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <LinkButton to={`/practice?exam=${exam}`}>
          <Icon name="bulb" className="h-5 w-5" /> Start personalised practice
        </LinkButton>
      </Card>

      {o.history.length > 0 && (
        <Card>
          <h2 className="mb-2 font-display text-lg font-bold">Your mock exams</h2>
          <ul className="divide-y divide-slate-100">
            {o.history.map((h) => {
              const pct = Math.round((100 * h.correct) / h.total)
              return (
                <li key={h.id}>
                  <Link to={`/mocks/${h.id}/result`} className="flex min-h-12 items-center justify-between gap-3 py-2">
                    <span className="text-slate-600">{new Date(h.submittedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
                    <span className="flex-1 text-right font-semibold">{h.correct}/{h.total}</span>
                    <span className={`w-14 text-right font-display font-bold ${pct >= 70 ? 'text-green-700' : pct >= 50 ? 'text-amber-700' : 'text-red-700'}`}>{pct}%</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold">Syllabus</h2>
        {o.strands.map((s) => (
          <Card key={s.strand} className="p-0">
            <p className="border-b border-slate-100 px-4 py-3 text-sm font-bold uppercase tracking-wide text-brand-800">{s.strand}</p>
            <ul className="divide-y divide-slate-100">
              {s.topics.map((t) => (
                <li key={t.slug}>
                  <Link to={`/practice/${t.slug}?exam=${exam}`} className="flex min-h-12 items-center justify-between gap-2 px-4 py-2 hover:bg-slate-50">
                    <span className="min-w-0">
                      <span className="block font-medium">{t.title}</span>
                      <span className="text-xs text-slate-500">{t.classLevel}{t.score !== null ? ` · ${Math.round(t.score * 100)}%` : ''}</span>
                    </span>
                    <StatusBadge status={t.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </section>
    </div>
  )
}

interface Mock {
  id: string
  exam: string
  name: string
  status: 'in_progress' | 'submitted'
  endsAt: string
  serverNow: string
  draft: Record<string, string>
  questions: PublicQuestion[]
}

/** The timed paper: all questions, a navigator, autosave, and auto-submit when time runs out. */
export function MockRun() {
  const { id } = useParams()
  const mock = useQuery({ queryKey: ['mock', id], queryFn: () => api<Mock>(`/exams/mocks/${id}`), staleTime: Infinity, refetchOnWindowFocus: false })
  if (mock.isPending) return <PageSkeleton />
  if (mock.isError) return <ErrorState message={errorMessage(mock.error)} onRetry={() => mock.refetch()} />
  if (mock.data.status === 'submitted') return <Navigate to={`/mocks/${id}/result`} replace />
  return <MockPaper mock={mock.data} />
}

function MockPaper({ mock }: { mock: Mock }) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [answers, setAnswers] = useState<Record<string, string>>(mock.draft)
  const [index, setIndex] = useState(() => Math.max(0, mock.questions.findIndex((q) => !mock.draft[q.id])))
  const [confirming, setConfirming] = useState(false)
  // Time left is measured against the server clock, so a wrong phone clock doesn't matter.
  const [deadline] = useState(() => Date.now() + (new Date(mock.endsAt).getTime() - new Date(mock.serverNow).getTime()))
  const [left, setLeft] = useState(() => deadline - Date.now())
  const saved = useRef(JSON.stringify(mock.draft))

  const submit = useMutation({
    mutationFn: () => api(`/exams/mocks/${mock.id}/submit`, { method: 'POST', json: { answers } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['exams'] })
      qc.invalidateQueries({ queryKey: ['topics'] })
      qc.invalidateQueries({ queryKey: ['progress'] })
      qc.invalidateQueries({ queryKey: ['learning'] })
      navigate(`/mocks/${mock.id}/result`, { replace: true })
    },
  })

  useEffect(() => {
    const t = setInterval(() => setLeft(deadline - Date.now()), 1000)
    return () => clearInterval(t)
  }, [deadline])

  // Time's up: hand the paper in automatically.
  const timeUp = left <= 0
  const { mutate: submitNow, isPending: submitting, isError: submitFailed } = submit
  useEffect(() => {
    if (timeUp && !submitting && !submitFailed) submitNow()
  }, [timeUp, submitting, submitFailed, submitNow])

  // Autosave answers a moment after they change, so a reload or lost connection doesn't lose work.
  useEffect(() => {
    const body = JSON.stringify(answers)
    if (body === saved.current || timeUp) return
    const t = setTimeout(() => {
      api(`/exams/mocks/${mock.id}/answers`, { method: 'PUT', json: { answers } })
        .then(() => (saved.current = body))
        .catch(() => {})
    }, 1200)
    return () => clearTimeout(t)
  }, [answers, mock.id, timeUp])

  const q = mock.questions[index]
  const answered = mock.questions.filter((x) => answers[x.id]).length
  const mins = Math.max(0, Math.floor(left / 60_000))
  const secs = Math.max(0, Math.floor((left % 60_000) / 1000))
  const lowTime = left < 5 * 60_000

  return (
    <div className="space-y-4">
      <div className="sticky top-16 z-10 -mx-4 flex items-center justify-between gap-3 border-b border-line bg-paper/95 px-4 py-2 backdrop-blur md:top-4 md:mx-0 md:rounded-2xl md:border md:shadow-sm">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-ink">{mock.name}</p>
          <p className="text-xs text-slate-600">{answered} of {mock.questions.length} answered</p>
        </div>
        <p className={`rounded-xl px-3 py-1.5 font-display text-lg font-bold tabular-nums ${lowTime ? 'bg-red-100 text-red-800' : 'bg-ink text-white'}`} role="timer" aria-label={`${mins} minutes ${secs} seconds left`}>
          {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
        </p>
      </div>

      <Card>
        <p className="mb-2 flex justify-between gap-2 text-sm font-semibold text-slate-500">
          <span>Question {index + 1}</span>
          {q.topic && <span className="min-w-0 truncate">{q.topic.title}</span>}
        </p>
        <QuestionCard key={q.id} q={q} value={answers[q.id] ?? ''} onChange={(v) => setAnswers({ ...answers, [q.id]: v })} />
      </Card>

      <div className="flex gap-2">
        <Button variant="secondary" disabled={index === 0} onClick={() => setIndex(index - 1)}>
          <Icon name="back" className="h-5 w-5" /> Previous
        </Button>
        {index < mock.questions.length - 1 ? (
          <Button onClick={() => setIndex(index + 1)}>
            Next <Icon name="arrow" className="h-5 w-5" />
          </Button>
        ) : (
          <Button onClick={() => setConfirming(true)}>Finish</Button>
        )}
      </div>

      <Card>
        <p className="mb-2 text-sm font-semibold text-slate-700">Jump to a question</p>
        <div className="grid grid-cols-8 gap-1.5" role="list">
          {mock.questions.map((x, i) => (
            <button
              key={x.id}
              onClick={() => setIndex(i)}
              aria-label={`Question ${i + 1}${answers[x.id] ? ', answered' : ''}`}
              aria-current={i === index}
              className={`h-9 rounded-lg text-sm font-semibold ${i === index ? 'ring-2 ring-brand-600 ring-offset-1' : ''} ${answers[x.id] ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700'}`}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </Card>

      {confirming ? (
        <Card className="space-y-3 border-amber-200 bg-amber-50">
          <p className="font-semibold text-amber-950">
            Submit now? {answered < mock.questions.length ? `You have ${mock.questions.length - answered} unanswered — they count as wrong.` : 'You have answered every question.'}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>Keep going</Button>
            <Button onClick={() => submit.mutate()} loading={submit.isPending}>Submit</Button>
          </div>
        </Card>
      ) : (
        <Button variant="ghost" onClick={() => setConfirming(true)}>Submit exam</Button>
      )}
      {timeUp && submit.isPending && <Alert kind="info">Time's up! Handing in your paper…</Alert>}
      {submit.isError && (
        <Alert kind="error">
          {errorMessage(submit.error)} <button className="font-semibold underline" onClick={() => submit.mutate()}>Try again</button>
        </Alert>
      )}
    </div>
  )
}

interface MockResult {
  id: string
  exam: string
  name: string
  correct: number
  total: number
  score: number
  timeTakenSec: number
  topics: TopicResult[]
  strands: { strand: string; correct: number; total: number }[]
  review: ReviewItem[]
}

export function MockResultPage() {
  const { id } = useParams()
  const [review, setReview] = useState<'none' | 'wrong' | 'all'>('none')
  const result = useQuery({ queryKey: ['mock', id, 'result'], queryFn: () => api<MockResult>(`/exams/mocks/${id}/result`) })
  if (result.isPending) return <PageSkeleton />
  if (result.isError) return <ErrorState message={errorMessage(result.error)} onRetry={() => result.refetch()} />
  const r = result.data
  const weak = r.topics.filter((t) => t.status !== 'strong')
  const strong = r.topics.filter((t) => t.status === 'strong')
  const mins = Math.round(r.timeTakenSec / 60)

  return (
    <div className="space-y-4">
      <PageHeader title={r.score >= 70 ? 'Excellent work! 🎉' : r.score >= 50 ? 'Good effort 💪' : "Let's build on this 💪"} subtitle={r.name} back={`/exams/${r.exam}`} />
      <Card className="!border-ink !bg-ink text-center text-white">
        <p className="font-display text-6xl font-extrabold text-sun-400">{r.score}%</p>
        <p className="mt-1 text-slate-200">{r.correct} of {r.total} correct · {mins} min</p>
      </Card>

      <Card>
        <h2 className="mb-3 font-display text-lg font-bold">By section</h2>
        <ul className="space-y-3">
          {r.strands.map((s) => {
            const pct = s.total ? s.correct / s.total : 0
            return (
              <li key={s.strand}>
                <div className="mb-1 flex justify-between gap-2 text-sm">
                  <span className="font-medium">{s.strand}</span>
                  <span className="text-slate-600">{s.correct}/{s.total}</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${pct >= 0.75 ? 'bg-green-600' : pct >= 0.5 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${Math.max(3, pct * 100)}%` }} />
                </div>
              </li>
            )
          })}
        </ul>
      </Card>

      {weak.length > 0 && (
        <Card className="space-y-2">
          <h2 className="font-display text-lg font-bold">Work on these next</h2>
          <TopicResultList topics={weak.slice(0, 6)} />
          <LinkButton to={`/practice?exam=${r.exam}`}>
            <Icon name="bulb" className="h-5 w-5" /> Practise my weak topics
          </LinkButton>
        </Card>
      )}
      {strong.length > 0 && (
        <Card>
          <h2 className="mb-1 font-display text-lg font-bold">Your strengths</h2>
          <p className="text-slate-700">{strong.map((t) => t.title).join(', ')}</p>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button variant={review === 'wrong' ? 'primary' : 'secondary'} onClick={() => setReview(review === 'wrong' ? 'none' : 'wrong')}>
          Review mistakes
        </Button>
        <Button variant={review === 'all' ? 'primary' : 'secondary'} onClick={() => setReview(review === 'all' ? 'none' : 'all')}>
          All answers
        </Button>
      </div>
      {review !== 'none' && <ReviewList items={r.review} onlyWrong={review === 'wrong'} />}
      <LinkButton to={`/exams/${r.exam}`} variant="ghost">Back to {r.exam.toUpperCase()} prep</LinkButton>
    </div>
  )
}
