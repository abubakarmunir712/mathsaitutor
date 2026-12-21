import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { Icon } from '../components/Icon'
import { InlineMath } from '../components/MathText'
import MathText from '../components/MathText'
import { QuizRunner } from '../components/QuizRunner'
import { TopicResultList } from '../components/TopicResultList'
import { Alert, Button, Card, ErrorState, LinkButton, PageHeader, PageSkeleton } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { useMe, useSetClass } from '../lib/auth'
import type { PublicQuestion, ReviewItem, TopicResult } from '../lib/types'

interface Latest {
  inProgress: { id: string; answered: number; total: number } | null
  lastSubmitted: { id: string; submittedAt: string } | null
  submittedCount: number
}

export function DiagnosticIntro() {
  const navigate = useNavigate()
  const { data: me } = useMe()
  const latest = useQuery({ queryKey: ['diagnostic', 'latest'], queryFn: () => api<Latest>('/diagnostics/latest') })
  const start = useMutation({
    mutationFn: () => api<{ id: string }>('/diagnostics/start', { method: 'POST' }),
    onSuccess: ({ id }) => navigate(`/diagnostic/${id}`),
  })
  if (latest.isPending) return <PageSkeleton />
  const open = latest.data?.inProgress
  return (
    <div className="space-y-4">
      <PageHeader title="Find your gaps" subtitle="A quick test to see which topics you are strong in and which need work." back="/home" />
      <Card className="space-y-3">
        <ul className="space-y-2 text-slate-700">
          <li className="flex gap-2"><Icon name="check" className="h-5 w-5 shrink-0 text-brand-700" /> About 20 questions, 15–20 minutes</li>
          <li className="flex gap-2"><Icon name="check" className="h-5 w-5 shrink-0 text-brand-700" /> Covers the topics in your class ({me?.classLevel ?? 'SS2'}), so we can see what to work on</li>
          <li className="flex gap-2"><Icon name="check" className="h-5 w-5 shrink-0 text-brand-700" /> Free — no credits used</li>
          <li className="flex gap-2"><Icon name="check" className="h-5 w-5 shrink-0 text-brand-700" /> Have paper and a pen ready. It's fine to skip what you don't know.</li>
        </ul>
      </Card>
      {start.isError && <Alert kind="error">{errorMessage(start.error)}</Alert>}
      {open ? (
        <Button loading={start.isPending} onClick={() => start.mutate()}>
          Continue your test ({open.answered} of {open.total} done)
        </Button>
      ) : (
        <Button loading={start.isPending} onClick={() => start.mutate()}>
          {latest.data?.submittedCount ? 'Take the test again' : 'Start the test'}
        </Button>
      )}
      {latest.data?.lastSubmitted && (
        <LinkButton to={`/diagnostic/${latest.data.lastSubmitted.id}/result`} variant="secondary">
          See your last results
        </LinkButton>
      )}
    </div>
  )
}

interface AttemptView {
  id: string
  status: 'in_progress' | 'submitted'
  questions: PublicQuestion[]
  answers: Record<string, string>
}

export function DiagnosticRun() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const attempt = useQuery({ queryKey: ['diagnostic', id], queryFn: () => api<AttemptView>(`/diagnostics/${id}`), staleTime: Infinity })
  if (attempt.isPending) return <PageSkeleton />
  if (attempt.isError) return <ErrorState message={errorMessage(attempt.error)} onRetry={() => attempt.refetch()} />
  if (attempt.data.status === 'submitted') return <Navigate to={`/diagnostic/${id}/result`} replace />
  return (
    <div>
      <h1 className="mb-3 text-xl font-bold">Diagnostic test</h1>
      <QuizRunner
        questions={attempt.data.questions}
        initialAnswers={attempt.data.answers}
        onSaveAnswer={(questionId, answer) => api(`/diagnostics/${id}/answer`, { method: 'POST', json: { questionId, answer } })}
        onSubmit={async () => {
          await api(`/diagnostics/${id}/submit`, { method: 'POST' })
          qc.invalidateQueries()
          navigate(`/diagnostic/${id}/result`, { replace: true })
        }}
      />
    </div>
  )
}

interface Result {
  id: string
  correct: number
  total: number
  topics: TopicResult[]
  review: ReviewItem[]
  classLevel: string | null
  moveUp: string | null
}

export function DiagnosticResult() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [showReview, setShowReview] = useState(false)
  const setClass = useSetClass()
  const result = useQuery({ queryKey: ['diagnostic', id, 'result'], queryFn: () => api<Result>(`/diagnostics/${id}/result`) })
  if (result.isPending) return <PageSkeleton />
  if (result.isError) return <ErrorState message={errorMessage(result.error)} onRetry={() => result.refetch()} />
  const r = result.data
  const weak = r.topics.filter((t) => t.status === 'weak').length
  const pct = Math.round((r.correct / r.total) * 100)
  return (
    <div className="space-y-4">
      <PageHeader title="Your results" back="/home" />
      <Card className="text-center">
        <p className="text-5xl font-extrabold text-brand-800">{pct}%</p>
        <p className="mt-1 text-slate-700">
          You got <strong>{r.correct}</strong> of {r.total} questions right.
        </p>
        <p className="mt-2 text-slate-600">
          {weak > 0 ? `${weak} topic${weak > 1 ? 's need' : ' needs'} work. Let's fix the basics first.` : 'Great work! Keep practising to stay strong.'}
        </p>
      </Card>
      {r.moveUp && (
        <Card className="space-y-2 border-sun-400 bg-sun-400/10">
          <p className="font-bold">You're ready for {r.moveUp}! 🚀</p>
          <p className="text-slate-700">You did really well on {r.classLevel} topics. Move up to {r.moveUp} to get tested and taught on the next level.</p>
          <Button loading={setClass.isPending} onClick={() => setClass.mutate(r.moveUp!, { onSuccess: () => navigate('/diagnostic') })}>
            Move up to {r.moveUp}
          </Button>
          {setClass.isError && <Alert kind="error">{errorMessage(setClass.error)}</Alert>}
        </Card>
      )}
      <LinkButton to="/learn">
        Start fixing weak topics <Icon name="arrow" className="h-5 w-5" />
      </LinkButton>
      <Card>
        <h2 className="text-lg font-bold">Topic by topic</h2>
        <TopicResultList topics={r.topics} />
      </Card>
      <Button variant="secondary" onClick={() => setShowReview(!showReview)} aria-expanded={showReview}>
        {showReview ? 'Hide answers' : 'Check your answers'}
      </Button>
      {showReview && (
        <ol className="space-y-3">
          {r.review.map((q, i) => (
            <li key={q.id}>
              <Card className={q.isCorrect ? 'border-green-200' : 'border-red-200'}>
                <p className="mb-1 text-sm font-semibold text-slate-500">
                  {i + 1}. {q.topic?.title}
                </p>
                <MathText>{q.prompt}</MathText>
                <p className={`mt-2 flex items-start gap-1 text-sm font-semibold ${q.isCorrect ? 'text-green-800' : 'text-red-800'}`}>
                  <Icon name={q.isCorrect ? 'check' : 'cross'} className="h-5 w-5 shrink-0" />
                  <span>
                    Your answer: {q.yourAnswer ? <InlineMath>{q.yourAnswer}</InlineMath> : <em>skipped</em>}
                  </span>
                </p>
                {!q.isCorrect && (
                  <p className="mt-1 text-sm text-slate-700">
                    Correct answer: <InlineMath>{q.correctAnswer}</InlineMath>
                  </p>
                )}
                <details className="mt-2">
                  <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-brand-800">How to solve it</summary>
                  <MathText className="text-sm text-slate-700">{q.explanation}</MathText>
                </details>
              </Card>
            </li>
          ))}
        </ol>
      )}
      <p className="text-center text-sm text-slate-500">
        <Link to="/diagnostic" className="underline">
          Retake the test later
        </Link>{' '}
        to see how much you've improved.
      </p>
    </div>
  )
}
