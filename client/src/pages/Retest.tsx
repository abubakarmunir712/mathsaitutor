import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { Icon } from '../components/Icon'
import MathText, { InlineMath } from '../components/MathText'
import { QuizRunner } from '../components/QuizRunner'
import { Button, Card, ErrorState, LinkButton, PageHeader, PageSkeleton, StatusBadge, type Status } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import type { PublicQuestion, ReviewItem } from '../lib/types'
import { useStartRetest } from '../lib/useStartRetest'

interface RetestView {
  id: string
  status: 'in_progress' | 'submitted'
  topic: { slug: string; title: string }
  questions: PublicQuestion[]
}

export function RetestRun() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const retest = useQuery({ queryKey: ['retest', id], queryFn: () => api<RetestView>(`/retests/${id}`), staleTime: Infinity })
  if (retest.isPending) return <PageSkeleton />
  if (retest.isError) return <ErrorState message={errorMessage(retest.error)} onRetry={() => retest.refetch()} />
  if (retest.data.status === 'submitted') return <Navigate to={`/retest/${id}/result`} replace />
  return (
    <div>
      <h1 className="mb-3 text-xl font-bold">Retest: {retest.data.topic.title}</h1>
      <QuizRunner
        questions={retest.data.questions}
        submitLabel="Finish retest"
        onSubmit={async (answers) => {
          await api(`/retests/${id}/submit`, { method: 'POST', json: { answers } })
          qc.invalidateQueries()
          navigate(`/retest/${id}/result`, { replace: true })
        }}
      />
    </div>
  )
}

interface RetestResult {
  topic: { slug: string; title: string }
  correct: number
  total: number
  percent: number
  passed: boolean
  passMark: number
  scoreBefore: number | null
  scoreAfter: number | null
  status: Status
  next: { slug: string; title: string; reason: string; lesson: { id: string } | null; nextAction: 'lesson' | 'retest' } | null
  review: ReviewItem[]
}

const pct = (n: number | null) => (n === null ? '–' : `${Math.round(n * 100)}%`)

export function RetestResultPage() {
  const { id } = useParams()
  const [showReview, setShowReview] = useState(false)
  const result = useQuery({ queryKey: ['retest', id, 'result'], queryFn: () => api<RetestResult>(`/retests/${id}/result`) })
  const again = useStartRetest()
  if (result.isPending) return <PageSkeleton />
  if (result.isError) return <ErrorState message={errorMessage(result.error)} onRetry={() => result.refetch()} />
  const r = result.data
  const change = r.scoreBefore !== null && r.scoreAfter !== null ? Math.round((r.scoreAfter - r.scoreBefore) * 100) : null
  return (
    <div className="space-y-4">
      <PageHeader title={r.passed ? 'Well done! 🎉' : 'Keep going 💪'} subtitle={r.topic.title} back={`/topics/${r.topic.slug}`} />
      <Card className="text-center">
        <p className={`text-5xl font-extrabold ${r.passed ? 'text-green-700' : 'text-amber-700'}`}>{Math.round(r.percent * 100)}%</p>
        <p className="mt-1 text-slate-700">
          {r.correct} of {r.total} right · pass mark {Math.round(r.passMark * 100)}%
        </p>
        <div className="mt-3 flex items-center justify-center gap-2">
          <span className="text-sm text-slate-600">Topic status now:</span>
          <StatusBadge status={r.status} />
        </div>
        <p className="mt-3 text-sm text-slate-700">
          Topic score: {pct(r.scoreBefore)} → <strong>{pct(r.scoreAfter)}</strong>
          {change !== null && change !== 0 && (
            <span className={change > 0 ? 'text-green-700' : 'text-red-700'}> ({change > 0 ? '+' : ''}{change})</span>
          )}
        </p>
      </Card>
      {r.passed ? (
        r.next ? (
          <Card className="space-y-2">
            <p className="text-sm font-bold uppercase tracking-wide text-brand-700">Next up</p>
            <p className="text-lg font-bold">{r.next.title}</p>
            <p className="text-slate-700">{r.next.reason}</p>
            <LinkButton to={r.next.nextAction === 'lesson' && r.next.lesson ? `/lessons/${r.next.lesson.id}` : `/topics/${r.next.slug}`}>
              Keep going <Icon name="arrow" className="h-5 w-5" />
            </LinkButton>
          </Card>
        ) : (
          <LinkButton to="/progress">See your progress</LinkButton>
        )
      ) : (
        <Card className="space-y-2">
          <p className="text-slate-700">Not quite there yet — that's okay. Try one of these, then take another retest:</p>
          <LinkButton to={`/topics/${r.topic.slug}`} variant="secondary">
            <Icon name="learn" className="h-5 w-5" /> Re-read the lesson
          </LinkButton>
          <LinkButton to={`/tutor?topic=${r.topic.slug}`} variant="secondary">
            <Icon name="tutor" className="h-5 w-5" /> Ask the tutor for help
          </LinkButton>
          <Button loading={again.isPending} onClick={() => again.mutate(r.topic.slug)}>
            <Icon name="refresh" className="h-5 w-5" /> Try another retest
          </Button>
        </Card>
      )}
      <Button variant="ghost" onClick={() => setShowReview(!showReview)} aria-expanded={showReview}>
        {showReview ? 'Hide answers' : 'Check your answers'}
      </Button>
      {showReview &&
        r.review.map((q, i) => (
          <Card key={q.id} className={q.isCorrect ? 'border-green-200' : 'border-red-200'}>
            <p className="mb-1 text-sm font-semibold text-slate-500">Question {i + 1}</p>
            <MathText>{q.prompt}</MathText>
            <p className={`mt-2 text-sm font-semibold ${q.isCorrect ? 'text-green-800' : 'text-red-800'}`}>
              {q.isCorrect ? '✓' : '✗'} Your answer: {q.yourAnswer ? <InlineMath>{q.yourAnswer}</InlineMath> : <em>skipped</em>}
            </p>
            {!q.isCorrect && (
              <p className="text-sm">
                Correct answer: <InlineMath>{q.correctAnswer}</InlineMath>
              </p>
            )}
            <details className="mt-2">
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-brand-800">How to solve it</summary>
              <MathText className="text-sm">{q.explanation}</MathText>
            </details>
          </Card>
        ))}
    </div>
  )
}
