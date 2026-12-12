import type { ReviewItem } from '../lib/types'
import { Icon } from './Icon'
import MathText, { InlineMath } from './MathText'
import { Card, LinkButton } from './ui'

/** Marked questions with the worked solution; wrong ones offer the tutor's step-by-step help. */
export function ReviewList({ items, onlyWrong = false }: { items: ReviewItem[]; onlyWrong?: boolean }) {
  const shown = items.map((q, i) => ({ q, n: i + 1 })).filter(({ q }) => !onlyWrong || !q.isCorrect)
  if (!shown.length) return <p className="text-center text-slate-600">No wrong answers to review. Brilliant!</p>
  return (
    <div className="space-y-3">
      {shown.map(({ q, n }) => (
        <Card key={q.id} className={q.isCorrect ? 'border-green-200' : 'border-red-200'}>
          <p className="mb-1 flex justify-between gap-2 text-sm font-semibold text-slate-500">
            <span>Question {n}</span>
            {q.topic && <span className="min-w-0 truncate">{q.topic.title}</span>}
          </p>
          <MathText>{q.prompt}</MathText>
          <p className={`mt-2 text-sm font-semibold ${q.isCorrect ? 'text-green-800' : 'text-red-800'}`}>
            {q.isCorrect ? '✓' : '✗'} Your answer: {q.yourAnswer ? <InlineMath>{q.yourAnswer}</InlineMath> : <em>not answered</em>}
          </p>
          {!q.isCorrect && (
            <p className="text-sm">
              Correct answer: <InlineMath>{q.correctAnswer}</InlineMath>
            </p>
          )}
          <details className="mt-2" open={!q.isCorrect}>
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-brand-800">How to solve it</summary>
            <MathText className="text-sm">{q.explanation}</MathText>
          </details>
          {!q.isCorrect && q.topic && (
            <div className="mt-2">
              <LinkButton
                variant="ghost"
                to={`/tutor?topic=${q.topic.slug}&q=${encodeURIComponent(`I got this wrong. Help me understand how to solve it: ${q.prompt}`)}`}
              >
                <Icon name="tutor" className="h-5 w-5" /> Still confused? Ask the tutor
              </LinkButton>
            </div>
          )}
        </Card>
      ))}
    </div>
  )
}
