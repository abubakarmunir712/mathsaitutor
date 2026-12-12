import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { Alert, Button, Card, ErrorState, LinkButton, PageHeader, PageSkeleton, StatusBadge, type Status } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import type { TopicSummary } from '../lib/types'
import { useStartRetest } from '../lib/useStartRetest'

export interface PathItem {
  slug: string
  kind: 'foundation' | 'weak' | 'check' | 'developing'
  reason: string
  topic: { slug: string; title: string; classLevel: string }
  status: Status
  lesson: { id: string; title: string; completed: boolean } | null
  nextAction: 'lesson' | 'retest'
}

const KIND_LABEL: Record<PathItem['kind'], string> = {
  foundation: 'Fix this first',
  weak: 'Needs work',
  check: 'Quick check',
  developing: 'Almost there',
}

export function PathCard({ item, step }: { item: PathItem; step?: number }) {
  const retest = useStartRetest()
  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        {step !== undefined && (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-bold text-white" aria-label={`Step ${step}`}>
            {step}
          </span>
        )}
        <p className="min-w-0 flex-1 text-xs font-bold uppercase tracking-wide text-brand-700">{KIND_LABEL[item.kind]}</p>
        <StatusBadge status={item.status} />
      </div>
      <div>
        <Link to={`/topics/${item.slug}`} className="text-lg font-bold leading-snug text-ink underline-offset-2 hover:underline">
          {item.topic.title}
        </Link>
        {item.topic.classLevel && <p className="text-xs text-slate-500">{item.topic.classLevel}</p>}
      </div>
      <p className="text-slate-700">{item.reason}</p>
      {retest.isError && <Alert kind="error">{errorMessage(retest.error)}</Alert>}
      {item.nextAction === 'lesson' && item.lesson ? (
        <LinkButton to={`/lessons/${item.lesson.id}`}>
          <Icon name="learn" className="h-5 w-5" /> Study the lesson
        </LinkButton>
      ) : (
        <Button loading={retest.isPending} onClick={() => retest.mutate(item.slug)}>
          <Icon name="target" className="h-5 w-5" /> {item.kind === 'check' ? 'Take a quick check' : 'Take a retest'}
        </Button>
      )}
      {retest.isPending && <p className="text-center text-sm text-slate-600">Getting fresh questions ready…</p>}
    </Card>
  )
}

export default function Learn() {
  const path = useQuery({ queryKey: ['learning', 'path'], queryFn: () => api<{ tested: boolean; items: PathItem[] }>('/learning/path') })
  const topics = useQuery({ queryKey: ['topics'], queryFn: () => api<TopicSummary[]>('/topics') })
  if (path.isPending || topics.isPending) return <PageSkeleton />
  if (path.isError) return <ErrorState message={errorMessage(path.error)} onRetry={() => path.refetch()} />
  const ss2 = topics.data?.filter((t) => t.classLevel === 'SS2') ?? []
  const ss3 = topics.data?.filter((t) => t.classLevel === 'SS3') ?? []
  const foundations = topics.data?.filter((t) => t.classLevel !== 'SS2' && t.classLevel !== 'SS3') ?? []
  return (
    <div className="space-y-6">
      <PageHeader title="Your learning path" subtitle="Fix the basics first, then prove it with fresh questions." />
      {!path.data.tested ? (
        <Card className="space-y-3 text-center">
          <Icon name="target" className="mx-auto h-10 w-10 text-brand-700" />
          <p className="text-slate-700">Take the quick diagnostic test so we can build your personal learning path.</p>
          <LinkButton to="/diagnostic">Start the diagnostic test</LinkButton>
        </Card>
      ) : path.data.items.length === 0 ? (
        <Alert kind="success">No weak topics right now — brilliant! Pick any topic below to keep practising.</Alert>
      ) : (
        <ol className="space-y-3">
          {path.data.items.map((item, i) => (
            <li key={item.slug}>
              <PathCard item={item} step={i + 1} />
            </li>
          ))}
        </ol>
      )}
      <Link to="/exams/jamb" className="grid-ink flex items-center gap-3 rounded-2xl p-4 text-white">
        <Icon name="trophy" className="h-7 w-7 shrink-0 text-sun-400" />
        <span className="min-w-0 flex-1">
          <span className="block font-display font-bold">Preparing for JAMB?</span>
          <span className="text-sm text-slate-300">Mock exams and practice across the whole UTME syllabus</span>
        </span>
        <Icon name="arrow" className="h-5 w-5 shrink-0 text-sun-400" />
      </Link>
      <TopicGroup title="SS2 topics" topics={ss2} />
      <TopicGroup title="Foundations (JSS1 – SS1)" topics={foundations} />
      {ss3.length > 0 && <TopicGroup title="SS3 & JAMB topics" topics={ss3} />}
    </div>
  )
}

function TopicGroup({ title, topics }: { title: string; topics: TopicSummary[] }) {
  return (
    <section>
      <h2 className="mb-2 text-lg font-bold">{title}</h2>
      <Card className="p-0">
        <ul className="divide-y divide-slate-100">
          {topics.map((t) => (
            <li key={t.slug}>
              <Link to={`/topics/${t.slug}`} className="flex min-h-14 items-center justify-between gap-2 px-4 py-3">
                <span className="min-w-0">
                  <span className="block font-semibold text-ink">{t.title}</span>
                  {t.classLevel !== 'SS2' && <span className="text-xs text-slate-500">{t.classLevel}</span>}
                </span>
                <StatusBadge status={t.mastery.status} />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}
