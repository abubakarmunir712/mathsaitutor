import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Suspense } from 'react'
import { useMe } from '../lib/auth'
import { t } from '../lib/strings'
import { Icon } from './Icon'
import { Logo, Wordmark } from './Logo'
import { PageSkeleton } from './ui'

const TABS = [
  { to: '/home', label: t.nav.home, icon: 'home' },
  { to: '/learn', label: t.nav.learn, icon: 'learn' },
  { to: '/exams', label: t.nav.exams, icon: 'trophy' },
  { to: '/tutor', label: t.nav.tutor, icon: 'tutor' },
  { to: '/progress', label: t.nav.progress, icon: 'chart' },
]

export function Layout() {
  const { data: me } = useMe()
  const { pathname } = useLocation()
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line bg-paper/95 px-4 py-2 backdrop-blur">
        <Link to="/home" className="flex min-h-11 items-center gap-2" aria-label="Maths AI Bridge home">
          <Logo className="h-8 w-8" />
          <Wordmark />
        </Link>
        <Link
          to="/credits"
          className="flex min-h-11 items-center gap-1.5 rounded-full border border-amber-200 bg-sun-100 px-3 text-sm font-bold text-amber-950"
          aria-label={`Credits: ${me?.creditBalance ?? 0}. Tap to top up.`}
        >
          <Icon name="coin" className="h-5 w-5" />
          {me?.creditBalance ?? '–'}
        </Link>
      </header>
      <main className="flex-1 px-4 pb-28 pt-4">
        <Suspense key={pathname} fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur" aria-label="Main">
        <ul className="mx-auto grid max-w-2xl grid-cols-5">
          {TABS.map((tab) => (
            <li key={tab.to}>
              <NavLink
                to={tab.to}
                className={({ isActive }) =>
                  `flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold leading-tight ${isActive ? 'text-ink' : 'text-slate-500'}`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`rounded-full px-3.5 py-1 transition-colors ${isActive ? 'bg-sun-400 text-ink' : ''}`}>
                      <Icon name={tab.icon} className="h-6 w-6" />
                    </span>
                    <span className="text-center">{tab.label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
