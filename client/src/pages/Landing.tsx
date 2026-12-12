import { Link } from 'react-router'
import { Icon } from '../components/Icon'
import { Logo, Wordmark } from '../components/Logo'
import { buttonClass } from '../components/ui'

const STEPS = [
  { n: 1, title: 'Find your gaps', text: 'A free 20-question test shows which topics you are strong in, and which ones are holding you back.' },
  { n: 2, title: 'Fix the root cause', text: 'Struggling with quadratics? Often the real problem is factorisation or negative numbers. We fix that first.' },
  { n: 3, title: 'Prove you’ve got it', text: 'Fresh practice questions get harder as you improve, until you can solve them on your own.' },
]

const FEATURES = [
  { icon: 'camera', title: 'Snap your working', text: 'Solve on paper as usual. Take a photo and see the exact step where it went wrong — and why.' },
  { icon: 'tutor', title: 'A tutor that teaches', text: 'Explains the idea, shows a similar example, then lets you try. Hints when you are stuck, not just answers.' },
  { icon: 'learn', title: 'Lessons for every topic', text: 'Short, clear lessons with worked examples, from JSS1 basics to SS3 calculus.' },
  { icon: 'target', title: 'Practice that levels up', text: 'Warm-up → Standard → Challenge. Questions adjust to you after every answer.' },
  { icon: 'trophy', title: 'JAMB mock exams', text: 'Timed 40-question papers with section-by-section results and practice for your weak topics.' },
  { icon: 'chart', title: 'See your progress', text: 'Track every topic from “needs work” to “strong”, and watch your scores climb.' },
]

export default function Landing() {
  return (
    <div className="min-h-dvh">
      {/* Hero: a chalkboard on graph paper */}
      <section className="grid-ink relative overflow-hidden text-white">
        <FloatingSymbols />
        <div className="relative mx-auto max-w-5xl px-4 pb-14 pt-5 md:pb-20">
          <nav className="flex items-center justify-between gap-3">
            <Link to="/" className="flex items-center gap-2" aria-label="Maths AI Bridge">
              <Logo className="h-9 w-9 ring-1 ring-white/20 rounded-[10px]" />
              <Wordmark light />
            </Link>
            <Link to="/login" className="min-h-11 rounded-xl px-3 py-2.5 text-sm font-semibold text-white hover:bg-white/10">
              Log in
            </Link>
          </nav>

          <div className="mt-10 grid items-center gap-10 md:mt-14 md:grid-cols-[1.1fr_1fr]">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-sun-400 ring-1 ring-white/15">
                <span aria-hidden="true">🇳🇬</span> Maths for JSS & SS students
              </p>
              <h1 className="mt-4 font-display text-[2.3rem] font-extrabold leading-[1.04] tracking-tight md:text-6xl">
                Don’t just copy the answer.{' '}
                <span className="relative whitespace-nowrap text-sun-400">
                  Understand it.
                  <svg viewBox="0 0 200 12" className="absolute -bottom-2 left-0 h-3 w-full" aria-hidden="true">
                    <path d="M2 9c40-6 90-8 196-4" fill="none" stroke="#17a35a" strokeWidth="4" strokeLinecap="round" />
                  </svg>
                </span>
              </h1>
              <p className="mt-5 max-w-xl text-lg text-slate-200">
                Maths AI Bridge is your personal maths teacher. Snap a photo of your working, see exactly where it went wrong, and fix the topic behind
                the mistake — then get ready for WAEC, NECO and JAMB.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link to="/register" className={`${buttonClass('primary', false)} !bg-sun-400 !text-ink !shadow-[0_3px_0_0_#b8860b] hover:!bg-amber-300`}>
                  Start learning free <Icon name="arrow" className="h-5 w-5" />
                </Link>
                <Link to="/login" className={`${buttonClass('ghost', false)} !text-white ring-1 ring-white/25 hover:!bg-white/10`}>
                  I already have an account
                </Link>
              </div>
              <p className="mt-3 text-sm text-slate-300">20 free credits when you join · No card needed</p>
            </div>
            <CheckedWorkingDemo />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-5xl px-4 py-14">
        <p className="text-sm font-bold uppercase tracking-widest text-brand-700">How it works</p>
        <h2 className="mt-2 font-display text-3xl font-extrabold text-ink md:text-4xl">From “I don’t get it” to “I can do this”</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="relative rounded-2xl border border-line bg-white p-5">
              <span className="font-display text-5xl font-extrabold text-brand-600" aria-hidden="true">{s.n}</span>
              <h3 className="mt-1 text-xl font-bold text-ink">{s.title}</h3>
              <p className="mt-1 text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Features */}
      <section className="border-y border-line bg-white/70">
        <div className="mx-auto max-w-5xl px-4 py-14">
          <p className="text-sm font-bold uppercase tracking-widest text-brand-700">Everything in one place</p>
          <h2 className="mt-2 font-display text-3xl font-extrabold text-ink md:text-4xl">Built for the Nigerian maths curriculum</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.title} className="rounded-2xl border border-line bg-paper p-5">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ink text-sun-400">
                  <Icon name={f.icon} className="h-6 w-6" />
                </span>
                <h3 className="mt-3 text-lg font-bold text-ink">{f.title}</h3>
                <p className="mt-1 text-slate-600">{f.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Exam prep */}
      <section className="mx-auto max-w-5xl px-4 py-14">
        <div className="grid-ink overflow-hidden rounded-3xl p-6 text-white md:p-10">
          <div className="grid items-center gap-8 md:grid-cols-2">
            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-sun-400">Exam prep</p>
              <h2 className="mt-2 font-display text-3xl font-extrabold md:text-4xl">Walk into JAMB ready</h2>
              <p className="mt-3 text-slate-200">
                Timed mock exams in the real UTME format. Your results show which sections need work, and your practice focuses on exactly those
                topics.
              </p>
            </div>
            <ul className="grid grid-cols-3 gap-3 text-center">
              {[
                { name: 'JAMB', note: 'Available now', on: true },
                { name: 'WAEC', note: 'Coming soon', on: false },
                { name: 'NECO', note: 'Coming soon', on: false },
              ].map((e) => (
                <li key={e.name} className={`rounded-2xl p-4 ${e.on ? 'bg-sun-400 text-ink' : 'bg-white/10 text-white'}`}>
                  <p className="font-display text-xl font-extrabold">{e.name}</p>
                  <p className={`text-xs font-semibold ${e.on ? 'text-ink/80' : 'text-slate-300'}`}>{e.note}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Parents & teachers */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: 'coin', title: 'Affordable', text: 'Diagnostic test, lessons and practice are free. AI help uses credits from ₦500.' },
            { icon: 'lock', title: 'Safe for students', text: 'No ads, no trackers. Photos are deleted straight after checking.' },
            { icon: 'star', title: 'Honest feedback', text: 'If a photo is unclear we ask for a better one instead of guessing — and you aren’t charged.' },
          ].map((p) => (
            <div key={p.title} className="flex gap-3 rounded-2xl border border-line bg-white p-5">
              <Icon name={p.icon} className="h-6 w-6 shrink-0 text-brand-700" />
              <div>
                <h3 className="font-bold text-ink">{p.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{p.text}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-10 text-center">
          <Link to="/register" className={buttonClass('primary', false)}>
            Create your free account <Icon name="arrow" className="h-5 w-5" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-line py-6 text-center text-sm text-slate-500">
        <span className="font-semibold text-ink">Maths AI Bridge</span> · Learn maths, step by step ·{' '}
        <Link to="/privacy" className="underline">
          Privacy notice
        </Link>
      </footer>
    </div>
  )
}

/** A phone-sized card showing what a checked solution looks like: the product in one glance. */
function CheckedWorkingDemo() {
  const steps = [
    // Plain text, not KaTeX: keeps the maths renderer out of the landing page download.
    { tex: 'x² − 5x + 6 = 0', ok: true },
    { tex: 'x² − 2x − 3x + 6 = 0', ok: true },
    { tex: 'x(x − 2) − 3(x + 2) = 0', ok: false, note: 'Sign slip: −3 × −2 = +6, so the bracket is (x − 2).' },
    { tex: '(x − 3)(x + 2) = 0', ok: false },
  ]
  return (
    <div className="relative mx-auto w-full max-w-sm">
      <div className="absolute -inset-3 -rotate-2 rounded-[2rem] bg-sun-400/90" aria-hidden="true" />
      <div className="relative rounded-[1.6rem] bg-white p-4 text-ink shadow-2xl" role="img" aria-label="Example: a photo of a student's working, checked step by step, with the first mistake highlighted at step 3">
        <div className="flex items-center justify-between">
          <p className="font-display font-bold">Your working</p>
          <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-800">Mistake in step 3</span>
        </div>
        <ol className="mt-3 space-y-2">
          {steps.map((s, i) => (
            <li key={i} className={`rounded-xl border-2 p-2.5 ${s.ok ? 'border-green-100 bg-green-50' : i === 2 ? 'border-red-400 bg-red-50' : 'border-red-100 bg-red-50/50'}`}>
              <div className="flex items-center gap-2">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${s.ok ? 'bg-green-700' : 'bg-red-600'}`}>{s.ok ? '✓' : '✗'}</span>
                <span className="min-w-0 font-serif text-[15px] italic">{s.tex}</span>
              </div>
              {s.note && <p className="mt-1.5 pl-8 text-xs text-slate-700">{s.note}</p>}
            </li>
          ))}
        </ol>
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-brand-50 p-2.5 text-xs font-medium text-brand-900">
          <Icon name="bulb" className="h-4 w-4 shrink-0" />
          <span>Root cause: <strong>directed numbers</strong>. A short lesson is ready.</span>
        </div>
      </div>
    </div>
  )
}

function FloatingSymbols() {
  const symbols = [
    { s: 'π', c: 'left-[6%] top-[22%] text-5xl', r: '-12deg' },
    { s: '√x', c: 'right-[8%] top-[12%] text-4xl', r: '10deg' },
    { s: 'x²', c: 'left-[44%] top-[8%] text-3xl', r: '-6deg' },
    { s: '÷', c: 'right-[42%] bottom-[8%] text-5xl', r: '8deg' },
    { s: 'θ', c: 'left-[3%] bottom-[10%] text-4xl', r: '14deg' },
    { s: 'Σ', c: 'right-[3%] bottom-[30%] text-5xl', r: '-10deg' },
  ]
  return (
    <div className="pointer-events-none absolute inset-0 select-none" aria-hidden="true">
      {symbols.map((x) => (
        <span key={x.s} className={`float-slow absolute font-display font-bold text-white/10 ${x.c}`} style={{ ['--r' as string]: x.r, transform: `rotate(${x.r})` }}>
          {x.s}
        </span>
      ))}
    </div>
  )
}
