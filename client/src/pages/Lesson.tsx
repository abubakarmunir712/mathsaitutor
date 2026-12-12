import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useParams } from 'react-router'
import { Icon } from '../components/Icon'
import MathText, { InlineMath } from '../components/MathText'
import { Alert, Button, Card, ErrorState, LinkButton, PageHeader, PageSkeleton } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { useStartRetest } from '../lib/useStartRetest'

interface LessonView {
  id: string
  title: string
  contentMarkdown: string
  workedExamples: { problem: string; steps: string[]; answer: string }[]
  topic: { slug: string; title: string; classLevel: string }
  completedAt: string | null
}

function WorkedExample({ ex, n }: { ex: LessonView['workedExamples'][number]; n: number }) {
  const [shown, setShown] = useState(1)
  const all = shown >= ex.steps.length
  return (
    <Card className="space-y-3">
      <p className="text-sm font-bold uppercase tracking-wide text-brand-700">Worked example {n}</p>
      <MathText className="font-medium">{ex.problem}</MathText>
      <ol className="space-y-2">
        {ex.steps.slice(0, shown).map((s, i) => (
          <li key={i} className="flex gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">{i + 1}</span>
            <div className="min-w-0 flex-1 overflow-x-auto pt-0.5">
              <InlineMath>{s}</InlineMath>
            </div>
          </li>
        ))}
      </ol>
      {all ? (
        <p className="rounded-xl bg-green-50 p-3 font-semibold text-green-900">
          Answer: <InlineMath>{ex.answer}</InlineMath>
        </p>
      ) : (
        <Button variant="secondary" onClick={() => setShown(shown + 1)}>
          Show next step
        </Button>
      )}
    </Card>
  )
}

export default function Lesson() {
  const { id } = useParams()
  const qc = useQueryClient()
  const lesson = useQuery({ queryKey: ['lessons', id], queryFn: () => api<LessonView>(`/lessons/${id}`) })
  const complete = useMutation({
    mutationFn: () => api(`/lessons/${id}/complete`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['lessons', id] })
      qc.invalidateQueries({ queryKey: ['learning'] })
      qc.invalidateQueries({ queryKey: ['topics'] })
      qc.invalidateQueries({ queryKey: ['progress'] })
    },
  })
  const retest = useStartRetest()
  if (lesson.isPending) return <PageSkeleton />
  if (lesson.isError) return <ErrorState message={errorMessage(lesson.error)} onRetry={() => lesson.refetch()} />
  const l = lesson.data
  return (
    <div className="space-y-4">
      <PageHeader title={l.title} subtitle={`${l.topic.title} · ${l.topic.classLevel}`} back={`/topics/${l.topic.slug}`} />
      <Card>
        <MathText>{l.contentMarkdown}</MathText>
      </Card>
      {l.workedExamples.map((ex, i) => (
        <WorkedExample key={i} ex={ex} n={i + 1} />
      ))}
      <Card className="space-y-2 bg-brand-50">
        {l.completedAt ? (
          <p className="flex items-center gap-2 font-semibold text-green-800">
            <Icon name="check" className="h-5 w-5" /> Lesson done! Now prove it with fresh questions.
          </p>
        ) : (
          <Button onClick={() => complete.mutate()} loading={complete.isPending}>
            <Icon name="check" className="h-5 w-5" /> I've finished this lesson
          </Button>
        )}
        {complete.isError && <Alert kind="error">{errorMessage(complete.error)}</Alert>}
        <LinkButton to={`/practice/${l.topic.slug}`} variant={l.completedAt ? 'primary' : 'secondary'}>
          <Icon name="target" className="h-5 w-5" /> Practise: answer or snap your working
        </LinkButton>
        <p className="text-center text-xs text-slate-600">Questions get harder as you get them right.</p>
        <Button variant="secondary" loading={retest.isPending} onClick={() => retest.mutate(l.topic.slug)}>
          <Icon name="star" className="h-5 w-5" /> Take a retest
        </Button>
        {retest.isError && <Alert kind="error">{errorMessage(retest.error)}</Alert>}
        <LinkButton to={`/tutor?topic=${l.topic.slug}`} variant="ghost">
          <Icon name="tutor" className="h-5 w-5" /> Ask the tutor about this
        </LinkButton>
      </Card>
    </div>
  )
}
