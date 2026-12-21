import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Suspense } from 'react'
import { useMe } from '../lib/auth'
import { t } from '../lib/strings'
import { Icon } from './Icon'
import { Logo, Wordmark } from './Logo'
import { RightRail } from './RightRail'
import { PageSkeleton } from './ui'

const TABS = [
  { to: '/home', label: t.nav.home, icon: 'home' },
  { to: '/learn', label: t.nav.learn, icon: 'learn' },
  { to: '/exams', label: t.nav.exams, icon: 'trophy' },
  { to: '/tutor', label: t.nav.tutor, icon: 'tutor' },
  { to: '/progress', label: t.nav.progress, icon: 'chart' },
]

/** Desktop sidebar has room for everything, including what mobile reaches from Home. */
const SIDEBAR = [...TABS.slice(0, 4), { to: '/check', label: 'Check my working', icon: 'camera' }, TABS[4], { to: '/credits', label: 'Credits', icon: 'coin' }]
const ADMIN_ITEM = { to: '/admin', label: 'Admin', icon: 'chart' }

/** Focused screens (a running test, a chat) hide the right-hand panel, like a lesson in a language app. */
const FOCUS = [/^\/tutor/, /^\/mocks\/[^/]+$/, /^\/diagnostic\/[^/]+$/, /^\/retest\/[^/]+$/]

export function Layout() {
  const { data: me } = useMe()
  const { pathname } = useLocation()
  const focus = FOCUS.some((r) => r.test(pathname))
  const admin = pathname.startsWith('/admin')
  const sidebar = me?.role === 'admin' ? [...SIDEBAR, ADMIN_ITEM] : SIDEBAR

  return (
    <div className="min-h-dvh">
      {/* Desktop: fixed sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-white px-3 py-5 md:flex xl:w-64">
        <Link to="/home" className="mb-6 flex items-center gap-2 px-3" aria-label="Maths AI Bridge home">
          <Logo className="h-9 w-9" />
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="flex-1">
          <ul className="space-y-1">
            {sidebar.map((tab) => (
              <li key={tab.to}>
                <NavLink
                  to={tab.to}
                  className={({ isActive }) =>
                    `flex min-h-12 items-center gap-3 rounded-xl border-2 px-3 font-semibold transition-colors ${
                      isActive ? 'border-sun-400 bg-sun-100 text-ink' : 'border-transparent text-slate-600 hover:bg-paper hover:text-ink'
                    }`
                  }
                >
                  <Icon name={tab.icon} className="h-6 w-6 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                  {tab.to === '/credits' && <span className="ml-auto rounded-full bg-sun-100 px-2 text-sm font-bold text-amber-950">{me?.creditBalance ?? '–'}</span>}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <Link to="/progress" className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-paper">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink font-display font-bold text-sun-400">{me?.name.charAt(0).toUpperCase()}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-ink">{me?.name}</span>
            <span className="block text-xs text-slate-500">{me?.role === 'admin' ? 'Administrator' : `${me?.classLevel} student`}</span>
          </span>
        </Link>
      </aside>

      {/* Mobile: top bar */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line bg-paper/95 px-4 py-2 backdrop-blur md:hidden">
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

      <div className="md:pl-60 xl:pl-64">
        <div className={`mx-auto flex gap-8 px-4 md:px-8 ${focus ? 'max-w-3xl' : admin ? 'max-w-7xl' : 'max-w-6xl'}`}>
          <main className="min-w-0 flex-1 pb-28 pt-4 md:pb-12 md:pt-8">
            <div className={focus || admin ? '' : 'mx-auto max-w-2xl'}>
              <Suspense key={pathname} fallback={<PageSkeleton />}>
                <Outlet />
              </Suspense>
            </div>
          </main>
          {!focus && !admin && (
            <aside className="hidden w-80 shrink-0 lg:block" aria-label="Your stats">
              <div className="sticky top-0 space-y-4 py-8">
                <RightRail />
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Mobile: bottom tabs */}
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Main">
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
