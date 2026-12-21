import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { PathCard } from './Learn'
import { Card, ErrorState, LinkButton, PageSkeleton } from '../components/ui'
import { errorMessage } from '../lib/api'
import { ClassCard } from '../components/ClassCard'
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
      <div className="grid-ink relative -mx-4 -mt-4 overflow-hidden px-4 pb-6 pt-5 text-white md:mx-0 md:mt-0 md:rounded-3xl md:px-8 md:py-8">
        <span className="pointer-events-none absolute -right-2 -top-3 font-display text-8xl font-bold text-white/10" aria-hidden="true">x²</span>
        <p className="text-sm font-semibold text-sun-400">{greeting()}</p>
        <h1 className="font-display text-3xl font-extrabold">Hi {firstName} 👋</h1>
        <p className="mt-1 text-slate-200">{fresh ? "Let's find out where you are in maths." : 'Ready for your next step?'}</p>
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
        <QuickAction to="/tutor" icon="tutor" title="Ask the tutor" text="Type or snap a question" />
      </div>

      <Link to="/exams/jamb" className="grid-ink flex items-center gap-4 rounded-2xl p-4 text-white">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sun-400 font-display text-xs font-extrabold text-ink">JAMB</span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-bold">JAMB exam prep</span>
          <span className="text-sm text-slate-300">Timed mocks + practice on your weak topics</span>
        </span>
        <Icon name="arrow" className="h-5 w-5 shrink-0 text-sun-400" />
      </Link>

      {me?.classLevel && <ClassCard classLevel={me.classLevel} nextClass={me.nextClass} moveUpDue={me.moveUpDue} />}

      <div className="grid grid-cols-3 gap-2 lg:hidden">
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
                  <span className="min-w-0 flex-1 truncate">{c.title.replace(/\$/g, '')}</span>
                </Link>
              </li>
            ))}
            {s.recent.tutor.slice(0, 3).map((c) => (
              <li key={c.id}>
                <Link to={`/tutor?c=${c.id}`} className="flex min-h-12 items-center gap-2 py-2">
                  <Icon name="tutor" className="h-5 w-5 shrink-0 text-slate-500" />
                  <span className="min-w-0 flex-1 truncate">{c.title.replace(/\$/g, '')}</span>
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
    <Link to={to} className="flex min-h-28 flex-col justify-between rounded-2xl border border-line bg-white p-4 shadow-sm hover:border-brand-500">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-sun-400">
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
    <Link to={to} className="rounded-2xl border border-line bg-white p-3 text-center shadow-sm">
      <span className="block font-display text-2xl font-extrabold text-ink">{value}</span>
      <span className="text-xs text-slate-600">{label}</span>
    </Link>
  )
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}
