import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Suspense } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { Icon } from '../../components/Icon'
import { Logo, Wordmark } from '../../components/Logo'
import { PageSkeleton } from '../../components/ui'
import { api } from '../../lib/api'
import { useMe } from '../../lib/auth'

const NAV = [
  { to: '/admin', label: 'Dashboard', icon: 'chart', end: true },
  { to: '/admin/students', label: 'Students', icon: 'star' },
  { to: '/admin/payments', label: 'Payments', icon: 'coin' },
  { to: '/admin/bundles', label: 'Credit bundles', icon: 'trophy' },
  { to: '/admin/credits', label: 'Give credits', icon: 'send' },
  { to: '/admin/pricing', label: 'AI pricing', icon: 'bulb' },
  { to: '/admin/activity', label: 'Activity log', icon: 'clock' },
  { to: '/admin/signups', label: 'Sign-ups', icon: 'target' },
  { to: '/admin/admins', label: 'Admins', icon: 'lock' },
]

/** The admin console: its own sign-in, navigation and look, with none of the student app around it. */
export function AdminShell() {
  const { data: me } = useMe()
  const { pathname } = useLocation()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const signOut = useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }).catch(() => undefined),
    onSuccess: () => {
      qc.clear()
      navigate('/admin/login', { replace: true })
    },
  })
  const signOutButton = (
    <button onClick={() => signOut.mutate()} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-300 hover:bg-white/10 hover:text-white">
      <Icon name="logout" className="h-5 w-5" /> Sign out
    </button>
  )
  return (
    <div className="min-h-dvh bg-paper">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-ink px-3 py-5 lg:flex">
        <Link to="/admin" className="mb-1 flex items-center gap-2 px-3" aria-label="Admin dashboard">
          <Logo className="h-9 w-9" />
          <Wordmark light />
        </Link>
        <p className="mb-5 px-3 text-xs font-bold uppercase tracking-widest text-sun-400">Admin console</p>
        <nav aria-label="Admin" className="flex-1">
          <ul className="space-y-1">
            {NAV.map((n) => (
              <li key={n.to}>
                <NavLink
                  to={n.to}
                  end={n.end}
                  className={({ isActive }) =>
                    `flex min-h-11 items-center gap-3 rounded-xl px-3 font-semibold transition-colors ${isActive ? 'bg-white/12 text-white' : 'text-slate-300 hover:bg-white/8 hover:text-white'}`
                  }
                >
                  <Icon name={n.icon} className="h-5 w-5 shrink-0" />
                  {n.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="border-t border-white/10 pt-3">
          <p className="truncate px-3 text-sm font-semibold text-white">{me?.name}</p>
          <p className="truncate px-3 pb-2 text-xs text-slate-400">{me?.email}</p>
          {signOutButton}
        </div>
      </aside>

      <header className="sticky top-0 z-20 bg-ink text-white lg:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <Link to="/admin" className="flex items-center gap-2">
            <Logo className="h-8 w-8" />
            <span className="font-display font-extrabold">Admin console</span>
          </Link>
          {signOutButton}
        </div>
        <nav aria-label="Admin" className="flex gap-1 overflow-x-auto px-3 pb-2">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => `whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold ${isActive ? 'bg-sun-400 text-ink' : 'text-slate-300'}`}
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="lg:pl-60">
        <div className="mx-auto max-w-7xl px-4 py-6 lg:px-8 lg:py-8">
          <Suspense key={pathname} fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  )
}
