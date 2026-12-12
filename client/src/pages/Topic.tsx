import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { Icon } from '../components/Icon'
import { Alert, Button, Card, ErrorState, LinkButton, PageHeader, PageSkeleton, StatusBadge, type Status } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { useStartRetest } from '../lib/useStartRetest'

interface TopicDetail {
  slug: string
  title: string
  description: string
  classLevel: string
  subtopics: string[]
  lesson: { id: string; title: string; completed: boolean } | null
  mastery: { score: number; status: Status; attempts: number; correct: number }
  prerequisites: { slug: string; title: string; status: Status }[]
  usedIn: { slug: string; title: string }[]
  recentRetests: { id: string; percent: number | null; passed: boolean | null; submittedAt: string }[]
}

export default function Topic() {
  const { slug } = useParams()
  const topic = useQuery({ queryKey: ['topics', slug], queryFn: () => api<TopicDetail>(`/topics/${slug}`) })
  const retest = useStartRetest()
  if (topic.isPending) return <PageSkeleton />
  if (topic.isError) return <ErrorState message={errorMessage(topic.error)} onRetry={() => topic.refetch()} />
  const t = topic.data
  return (
    <div className="space-y-4">
      <PageHeader title={t.title} subtitle={`${t.classLevel} · ${t.description}`} back="/learn" />
      <Card className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">Your level</p>
          <p className="font-semibold">{t.mastery.attempts ? `${Math.round(t.mastery.score * 100)}% (${t.mastery.correct} of ${t.mastery.attempts} right)` : 'Not tested yet'}</p>
        </div>
        <StatusBadge status={t.mastery.status} />
      </Card>
      <div className="space-y-2">
        {t.lesson && (
          <LinkButton to={`/lessons/${t.lesson.id}`} variant={t.lesson.completed ? 'secondary' : 'primary'}>
            <Icon name="learn" className="h-5 w-5" /> {t.lesson.completed ? 'Read the lesson again' : 'Study the lesson'}
          </LinkButton>
        )}
        <LinkButton to={`/practice/${t.slug}`} variant={t.lesson && !t.lesson.completed ? 'secondary' : 'primary'}>
          <Icon name="target" className="h-5 w-5" /> Practise (gets harder as you improve)
        </LinkButton>
        <Button variant="secondary" loading={retest.isPending} onClick={() => retest.mutate(t.slug)}>
          <Icon name="star" className="h-5 w-5" /> Take a retest (free)
        </Button>
        {retest.isPending && <p className="text-center text-sm text-slate-600">Getting fresh questions ready…</p>}
        {retest.isError && <Alert kind="error">{errorMessage(retest.error)}</Alert>}
        <LinkButton to={`/tutor?topic=${t.slug}`} variant="ghost">
          <Icon name="tutor" className="h-5 w-5" /> Ask the tutor about this
        </LinkButton>
      </div>
      {t.prerequisites.length > 0 && (
        <Card>
          <h2 className="mb-2 font-bold">You need these first</h2>
          <ul className="divide-y divide-slate-100">
            {t.prerequisites.map((p) => (
              <li key={p.slug}>
                <Link to={`/topics/${p.slug}`} className="flex min-h-12 items-center justify-between gap-2 py-2">
                  <span className="font-medium">{p.title}</span>
                  <StatusBadge status={p.status} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <h2 className="mb-2 font-bold">What's in this topic</h2>
        <ul className="list-disc space-y-1 pl-5 text-slate-700">
          {t.subtopics.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </Card>
      {t.recentRetests.length > 0 && (
        <Card>
          <h2 className="mb-2 font-bold">Your recent retests</h2>
          <ul className="space-y-1">
            {t.recentRetests.map((r) => (
              <li key={r.id}>
                <Link to={`/retest/${r.id}/result`} className="flex min-h-11 items-center justify-between">
                  <span className="text-slate-600">{new Date(r.submittedAt).toLocaleDateString()}</span>
                  <span className={`font-semibold ${r.passed ? 'text-green-800' : 'text-red-800'}`}>
                    {Math.round((r.percent ?? 0) * 100)}% {r.passed ? '✓ Passed' : '✗ Not yet'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
