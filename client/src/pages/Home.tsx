import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { PathCard } from './Learn'
import { Card, ErrorState, LinkButton, PageSkeleton } from '../components/ui'
import { errorMessage } from '../lib/api'
import { useMe } from '../lib/auth'
import { useSummary } from '../lib/progress'

export default function Home() {
  const { data: me } = useMe()
  const summary = useSummary()
  if (summary.isPending) return <PageSkeleton />
  if (summary.isError) return <ErrorState message={errorMessage(summary.error)} onRetry={() => summary.refetch()} />
  const s = summary.data
  const firstName = me?.name.split(' ')[0]
  const fresh = s.diagnosticsTaken === 0

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Hi {firstName} 👋</h1>
        <p className="text-slate-600">{fresh ? "Let's find out where you are in SS2 maths." : 'Ready for your next step?'}</p>
      </div>

      {fresh ? (
        <Card className="space-y-3 border-brand-200 bg-brand-50">
          <p className="text-sm font-bold uppercase tracking-wide text-brand-700">Start here</p>
          <p className="text-lg font-bold">Take the quick diagnostic test</p>
          <p className="text-slate-700">About 20 questions. We'll show you which topics are strong and which basics need fixing. It's free.</p>
          <LinkButton to="/diagnostic">
            {s.diagnosticInProgress ? 'Continue your test' : 'Start the test'} <Icon name="arrow" className="h-5 w-5" />
          </LinkButton>
        </Card>
      ) : s.nextStep ? (
        <section>
          <h2 className="mb-2 text-lg font-bold">Your next step</h2>
          <PathCard item={{ ...s.nextStep, topic: { slug: s.nextStep.slug, title: s.nextStep.title, classLevel: '' } }} />
          <Link to="/learn" className="mt-2 flex min-h-11 items-center justify-center gap-1 text-sm font-semibold text-brand-800">
            See your full learning path <Icon name="arrow" className="h-4 w-4" />
          </Link>
        </section>
      ) : (
        <Card className="space-y-2">
          <p className="font-bold">No weak topics right now — brilliant! 🎉</p>
          <p className="text-slate-700">Keep sharp: retake the diagnostic or practise any topic.</p>
          <LinkButton to="/learn" variant="secondary">Browse topics</LinkButton>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        <QuickAction to="/check" icon="camera" title="Check my working" text="Photo of your solution" />
        <QuickAction to="/tutor" icon="tutor" title="Ask the tutor" text="Any maths question" />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Credits" value={s.credits} to="/credits" />
        <Stat label="Tests taken" value={s.testsTaken} to="/progress" />
        <Stat label="Lessons done" value={s.lessonsCompleted} to="/learn" />
      </div>

      {(s.recent.checks.length > 0 || s.recent.tutor.length > 0) && (
        <Card>
          <h2 className="mb-1 font-bold">Recent activity</h2>
          <ul className="divide-y divide-slate-100">
            {s.recent.checks.slice(0, 3).map((c) => (
              <li key={c.id}>
                <Link to={`/check/${c.id}`} className="flex min-h-12 items-center gap-2 py-2">
                  <Icon name="camera" className="h-5 w-5 shrink-0 text-slate-500" />
                  <span className="min-w-0 flex-1 truncate">{c.title}</span>
                </Link>
              </li>
            ))}
            {s.recent.tutor.slice(0, 3).map((c) => (
              <li key={c.id}>
                <Link to={`/tutor?c=${c.id}`} className="flex min-h-12 items-center gap-2 py-2">
                  <Icon name="tutor" className="h-5 w-5 shrink-0 text-slate-500" />
                  <span className="min-w-0 flex-1 truncate">{c.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

function QuickAction({ to, icon, title, text }: { to: string; icon: string; title: string; text: string }) {
  return (
    <Link to={to} className="flex min-h-28 flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand-500">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-100 text-brand-800">
        <Icon name={icon} />
      </span>
      <span>
        <span className="block font-bold leading-tight">{title}</span>
        <span className="text-xs text-slate-600">{text}</span>
      </span>
    </Link>
  )
}

function Stat({ label, value, to }: { label: string; value: number; to: string }) {
  return (
    <Link to={to} className="rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm">
      <span className="block text-2xl font-extrabold text-slate-900">{value}</span>
      <span className="text-xs text-slate-600">{label}</span>
    </Link>
  )
}
