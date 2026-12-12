import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import MathText, { InlineMath } from '../components/MathText'
import { QuestionCard } from '../components/QuestionCard'
import { Alert, Button, Card, ErrorState, LinkButton, PageHeader, PageSkeleton, Spinner } from '../components/ui'
import { api, ApiError, errorMessage } from '../lib/api'
import { useMe, useRefreshCredits } from '../lib/auth'
import type { PublicQuestion } from '../lib/types'
import { usePhoto } from '../lib/usePhoto'

const CHECK_COST = 3

interface Next {
  topic: { slug: string; title: string }
  question: PublicQuestion
  level: number
  levelName: string
  streak: number
  mastery: number | null
}

interface Marked {
  isCorrect: boolean
  correctAnswer: string
  explanation: string
  level: number
  levelName: string
  change: 'up' | 'down' | null
  streak: number
  mastery: number | null
}

/** Adaptive practice for one topic (/practice/:slug) or the student's weakest exam topics (/practice?exam=jamb). */
export default function Practice() {
  const { slug } = useParams()
  const [params] = useSearchParams()
  const exam = params.get('exam') ?? undefined
  const navigate = useNavigate()
  const qc = useQueryClient()
  const refreshCredits = useRefreshCredits()
  const { data: me } = useMe()
  const [round, setRound] = useState(0)
  const [answer, setAnswer] = useState('')
  const photo = usePhoto()

  const query = new URLSearchParams({ ...(slug ? { topic: slug } : {}), ...(exam ? { exam } : {}) }).toString()
  const next = useQuery({
    queryKey: ['practice', slug, exam, round],
    queryFn: () => api<Next>(`/practice/next?${query}`),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
  const mark = useMutation({
    mutationFn: (q: PublicQuestion) => api<Marked>('/practice/answer', { method: 'POST', json: { questionId: q.id, answer, exam } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['topics'] })
      qc.invalidateQueries({ queryKey: ['learning'] })
      qc.invalidateQueries({ queryKey: ['progress'] })
    },
  })
  const check = useMutation({
    mutationFn: (q: PublicQuestion) => {
      const form = new FormData()
      form.append('questionText', q.prompt)
      form.append('questionId', q.id)
      form.append('image', photo.photo!.blob, 'working.jpg')
      return api<{ id: string }>('/checker/submit', { method: 'POST', body: form })
    },
    onSuccess: (s) => {
      refreshCredits()
      navigate(`/check/${s.id}`, { state: { back: `/practice${slug ? `/${slug}` : ''}${exam ? `?exam=${exam}` : ''}`, backLabel: 'Back to practice' } })
    },
  })

  function nextQuestion() {
    setAnswer('')
    mark.reset()
    check.reset()
    photo.clear()
    setRound((r) => r + 1)
    window.scrollTo({ top: 0 })
  }

  if (next.isPending) return <PageSkeleton />
  if (next.isError) return <ErrorState message={errorMessage(next.error)} onRetry={() => next.refetch()} />
  const { topic, question } = next.data
  const result = mark.data
  const level = result?.level ?? next.data.level
  const streak = result?.streak ?? next.data.streak
  const back = exam ? `/exams/${exam}` : `/topics/${topic.slug}`

  return (
    <div className="space-y-4">
      <PageHeader title={exam ? `${exam.toUpperCase()} practice` : 'Practice'} subtitle={topic.title} back={back} />
      <div className="flex items-center justify-between gap-3">
        <LevelMeter level={next.data.level} name={next.data.levelName} />
        {streak > 1 && <span className="rounded-full bg-sun-100 px-3 py-1 text-sm font-bold text-amber-900">🔥 {streak} in a row</span>}
      </div>

      <Card>
        <QuestionCard q={question} value={answer} onChange={(v) => !result && setAnswer(v)} />
      </Card>

      {!result ? (
        <div className="space-y-3">
          <Button onClick={() => mark.mutate(question)} loading={mark.isPending} disabled={!answer.trim()}>
            <Icon name="check" className="h-5 w-5" /> Check my answer
          </Button>
          {mark.isError && <Alert kind="error">{errorMessage(mark.error)}</Alert>}
          <PhotoCheck photo={photo} cost={CHECK_COST} balance={me?.creditBalance ?? 0} pending={check.isPending} error={check.error} onSend={() => check.mutate(question)} />
        </div>
      ) : (
        <div className="space-y-3">
          {result.change === 'up' && <Alert kind="success">⬆️ Level up! You're ready for <strong>{result.levelName}</strong> questions.</Alert>}
          {result.change === 'down' && <Alert kind="info">Let's build confidence with <strong>{result.levelName}</strong> questions first, then step back up.</Alert>}
          <Card className={result.isCorrect ? 'border-green-200 bg-green-50' : 'border-amber-200 bg-amber-50'}>
            <p className={`text-lg font-bold ${result.isCorrect ? 'text-green-900' : 'text-amber-900'}`}>{result.isCorrect ? '✓ Correct — well done!' : '✗ Not quite'}</p>
            {!result.isCorrect && (
              <p className="mt-1 text-slate-800">
                Correct answer: <InlineMath>{result.correctAnswer}</InlineMath>
              </p>
            )}
            <div className="mt-3 rounded-xl bg-white/80 p-3">
              <p className="mb-1 text-sm font-bold uppercase tracking-wide text-brand-700">How to solve it</p>
              <MathText>{result.explanation}</MathText>
            </div>
          </Card>
          <Button onClick={nextQuestion}>
            Next question <Icon name="arrow" className="h-5 w-5" />
          </Button>
          {!result.isCorrect && (
            <LinkButton to={`/tutor?topic=${topic.slug}&q=${encodeURIComponent(`I got this wrong, please help me understand it: ${question.prompt}`)}`} variant="secondary">
              <Icon name="tutor" className="h-5 w-5" /> Ask the tutor to explain
            </LinkButton>
          )}
        </div>
      )}
      <p className="text-center text-xs text-slate-500">
        Level {level} of 3 · Questions get harder as you get them right.{' '}
        {!exam && <Link className="font-semibold text-brand-800 underline" to={back}>Topic page</Link>}
      </p>
    </div>
  )
}

function LevelMeter({ level, name }: { level: number; name: string }) {
  return (
    <div className="flex items-center gap-2" aria-label={`Level ${level} of 3: ${name}`}>
      <div className="flex items-end gap-0.5" aria-hidden="true">
        {[1, 2, 3].map((l) => (
          <span key={l} className={`w-2 rounded-sm ${l <= level ? 'bg-brand-600' : 'bg-slate-200'}`} style={{ height: 6 + l * 5 }} />
        ))}
      </div>
      <span className="text-sm font-bold text-ink">{name}</span>
    </div>
  )
}

/** Solve on paper, then have the working checked from a photo. */
function PhotoCheck({
  photo,
  cost,
  balance,
  pending,
  error,
  onSend,
}: {
  photo: ReturnType<typeof usePhoto>
  cost: number
  balance: number
  pending: boolean
  error: unknown
  onSend: () => void
}) {
  const outOfCredits = error instanceof ApiError && error.code === 'insufficient_credits'
  return (
    <Card className="space-y-3 border-dashed border-brand-200 bg-brand-50/50">
      <div className="flex items-start gap-3">
        <Icon name="camera" className="mt-0.5 h-6 w-6 shrink-0 text-brand-700" />
        <div>
          <p className="font-semibold text-ink">Solved it on paper?</p>
          <p className="text-sm text-slate-600">Snap your working and we'll check every step and show where it went wrong.</p>
        </div>
      </div>
      <input ref={photo.inputRef} type="file" accept="image/*" capture="environment" className="sr-only" id="practice-photo" onChange={(e) => photo.pick(e.target.files?.[0])} />
      {photo.photo ? (
        <div className="space-y-2">
          <img src={photo.photo.url} alt="Your working" className="max-h-60 w-full rounded-xl border border-slate-200 bg-white object-contain" />
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={photo.open} disabled={pending}>Retake</Button>
            <Button type="button" onClick={onSend} loading={pending} disabled={balance < cost}>Check it ({cost} credits)</Button>
          </div>
          {pending && <p className="text-center text-sm text-slate-600">Reading your working and checking every step…</p>}
        </div>
      ) : (
        <label htmlFor="practice-photo" className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-brand-200 bg-white px-4 font-semibold text-brand-800 hover:border-brand-500">
          {photo.preparing ? <Spinner className="h-5 w-5" /> : <Icon name="camera" className="h-5 w-5" />} {photo.preparing ? 'Preparing photo…' : 'Upload a photo of my working'}
        </label>
      )}
      {photo.error && <Alert kind="error">{photo.error}</Alert>}
      {!!error && (
        <Alert kind="error">
          {errorMessage(error)} {outOfCredits && <Link to="/credits" className="font-semibold underline">Top up credits</Link>}
        </Alert>
      )}
      {balance < cost && !error && (
        <p className="text-sm text-slate-600">
          Checking uses {cost} credits and you have {balance}. <Link to="/credits" className="font-semibold text-brand-800 underline">Top up</Link>
        </p>
      )}
      <p className="text-xs text-slate-500">You're only charged if we can read your photo.</p>
    </Card>
  )
}
