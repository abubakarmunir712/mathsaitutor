import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { LinkButton } from '../components/ui'
import { t } from '../lib/strings'

const STEPS = [
  { icon: 'target', title: 'Find your gaps', text: 'A quick test shows which topics you are strong in and which need work.' },
  { icon: 'camera', title: 'Snap your working', text: 'Solve on paper, take a photo. We find the first step that went wrong.' },
  { icon: 'learn', title: 'Fix the root cause', text: 'Short lessons fix the basics first, then fresh questions prove you have got it.' },
]

export default function Landing() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4 py-6">
      <div className="flex items-center gap-2 font-bold text-brand-800">
        <img src="/favicon.svg" alt="" className="h-9 w-9" />
        <span className="text-xl">{t.appName}</span>
      </div>
      <section className="mt-8">
        <p className="mb-2 inline-block rounded-full bg-sun-100 px-3 py-1 text-sm font-semibold text-amber-900">For SS2 students</p>
        <h1 className="text-3xl font-extrabold leading-tight text-slate-900">Understand maths. Fix the real problem.</h1>
        <p className="mt-3 text-lg text-slate-700">{t.tagline}</p>
      </section>
      <div className="mt-6 space-y-3">
        <LinkButton to="/register">
          Get started free <Icon name="arrow" className="h-5 w-5" />
        </LinkButton>
        <LinkButton to="/login" variant="secondary">
          {t.auth.login}
        </LinkButton>
      </div>
      <ul className="mt-8 space-y-3">
        {STEPS.map((s) => (
          <li key={s.title} className="flex gap-3 rounded-2xl bg-white p-4 shadow-sm">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-800">
              <Icon name={s.icon} />
            </span>
            <span>
              <span className="block font-bold">{s.title}</span>
              <span className="text-slate-600">{s.text}</span>
            </span>
          </li>
        ))}
      </ul>
      <footer className="mt-auto pt-8 text-center text-sm text-slate-500">
        <Link to="/privacy" className="underline">
          Privacy notice
        </Link>
      </footer>
    </div>
  )
}
