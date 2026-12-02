import { useState } from 'react'
import type { PublicQuestion } from '../lib/types'
import { errorMessage } from '../lib/api'
import { QuestionCard } from './QuestionCard'
import { Alert, Button, Card } from './ui'

interface Props {
  questions: PublicQuestion[]
  initialAnswers?: Record<string, string>
  /** Persist one answer as the student moves on (diagnostic resume). */
  onSaveAnswer?: (questionId: string, answer: string) => Promise<unknown>
  onSubmit: (answers: Record<string, string>) => Promise<unknown>
  submitLabel?: string
}

/** One question per screen with a progress bar — easy on small phones. */
export function QuizRunner({ questions, initialAnswers = {}, onSaveAnswer, onSubmit, submitLabel = 'Finish and see results' }: Props) {
  // Resume at the first unanswered question (or the last one if all are answered).
  const firstUnanswered = questions.findIndex((q) => !initialAnswers[q.id])
  const [index, setIndex] = useState(firstUnanswered === -1 ? questions.length - 1 : firstUnanswered)
  const [answers, setAnswers] = useState<Record<string, string>>(initialAnswers)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const q = questions[index]
  const isLast = index === questions.length - 1
  const answeredCount = questions.filter((x) => answers[x.id]?.trim()).length

  async function go(next: number, finish = false) {
    setError(null)
    setBusy(true)
    try {
      const value = answers[q.id] ?? ''
      if (onSaveAnswer && value !== (initialAnswers[q.id] ?? '')) await onSaveAnswer(q.id, value)
      if (finish) await onSubmit(answers)
      else setIndex(next)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1 flex justify-between gap-2 text-sm font-medium text-slate-600">
          <span className="shrink-0">
            Question {index + 1} of {questions.length}
          </span>
          {q.topic && <span className="min-w-0 truncate text-right">{q.topic.title}</span>}
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={index + 1}>
          <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${((index + 1) / questions.length) * 100}%` }} />
        </div>
      </div>
      <Card>
        <QuestionCard key={q.id} q={q} value={answers[q.id] ?? ''} onChange={(v) => setAnswers({ ...answers, [q.id]: v })} />
      </Card>
      {error && <Alert kind="error">{error}</Alert>}
      <div className="space-y-2">
        {isLast ? (
          <Button loading={busy} onClick={() => go(index, true)}>
            {submitLabel}
          </Button>
        ) : (
          <Button loading={busy} onClick={() => go(index + 1)}>
            {answers[q.id]?.trim() ? 'Next question' : "Skip — I don't know"}
          </Button>
        )}
        {index > 0 && (
          <Button variant="ghost" disabled={busy} onClick={() => go(index - 1)}>
            Previous question
          </Button>
        )}
      </div>
      {isLast && answeredCount < questions.length && (
        <p className="text-center text-sm text-slate-600">
          You answered {answeredCount} of {questions.length}. Skipped questions count as wrong.
        </p>
      )}
    </div>
  )
}
