import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../components/Icon'
import { Logo, Wordmark } from '../components/Logo'
import { Alert, Button, buttonClass, Field, inputClass } from '../components/ui'
import { api, ApiError, errorMessage } from '../lib/api'
import { t } from '../lib/strings'

const CLASSES = ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3']

function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-2">
      <div className="grid-ink px-4 pb-10 pt-5 text-white lg:flex lg:flex-col lg:justify-center lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <Link to="/" className="flex min-h-11 items-center gap-2" aria-label={t.appName}>
            <Logo className="h-9 w-9 rounded-[10px] ring-1 ring-white/20" />
            <Wordmark light />
          </Link>
          <h1 className="mt-6 font-display text-3xl font-extrabold">{title}</h1>
          <p className="mt-1 text-slate-300">Learn maths step by step — and understand every answer.</p>
          <ul className="mt-10 hidden space-y-4 lg:block">
            {['Snap your working and see exactly where it went wrong', 'A tutor that teaches you how, not just the answer', 'Practice that levels up as you improve', 'Timed JAMB mock exams'].map((x) => (
              <li key={x} className="flex items-center gap-3 text-slate-200">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sun-400 text-ink"><Icon name="check" className="h-4 w-4" /></span>
                {x}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mx-auto -mt-5 w-full max-w-md px-4 pb-8 lg:mt-0 lg:flex lg:flex-col lg:justify-center">
        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">{children}</div>
      </div>
    </div>
  )
}

function useAuthMutation(path: string) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: (body: Record<string, string>) => api<{ verified?: boolean }>(path, { method: 'POST', json: body }),
    onSuccess: async (data, body) => {
      // A new account with an email address must open the link we sent before it can sign in.
      if (data?.verified === false) {
        navigate('/check-email', { replace: true, state: { email: body.email } })
        return
      }
      qc.clear()
      await qc.fetchQuery({ queryKey: ['me'], queryFn: () => api('/me') })
      navigate('/home', { replace: true })
    },
  })
}

export function Login() {
  const m = useAuthMutation('/auth/login')
  const [form, setForm] = useState({ email: '', password: '' })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    m.mutate(form)
  }
  return (
    <AuthShell title={t.auth.loginTitle}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t.auth.email}>
          <input className={inputClass} autoComplete="username" autoCapitalize="none" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
        <Field label={t.auth.password}>
          <input className={inputClass} type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        {m.isError && <Alert kind="error">{errorMessage(m.error)}</Alert>}
        {m.error instanceof ApiError && m.error.code === 'email_not_verified' && <ResendLink email={form.email} />}
        <Button type="submit" loading={m.isPending}>
          {t.auth.login}
        </Button>
      </form>
      <p className="mt-4 text-sm">
        <Link to="/forgot-password" className="font-semibold text-brand-800 underline">
          {t.auth.forgot}
        </Link>
      </p>
      <p className="mt-6 text-center text-slate-700">
        {t.auth.noAccount}{' '}
        <Link to="/register" className="font-semibold text-brand-800 underline">
          {t.auth.register}
        </Link>
      </p>
    </AuthShell>
  )
}

export function Register() {
  const m = useAuthMutation('/auth/register')
  const [form, setForm] = useState({ name: '', email: '', password: '', classLevel: '' })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    m.mutate(form)
  }
  return (
    <AuthShell title={t.auth.registerTitle}>
      <Alert kind="info">{t.auth.freeCredits}</Alert>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <Field label={t.auth.name}>
          <input className={inputClass} autoComplete="name" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label={t.auth.email}>
          <input className={inputClass} autoComplete="username" autoCapitalize="none" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
        <Field label={t.auth.password} hint="At least 6 characters">
          <input className={inputClass} type="password" autoComplete="new-password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold text-slate-700">{t.auth.classLevel}</legend>
          <div className="grid grid-cols-3 gap-2">
            {CLASSES.map((c) => (
              <label
                key={c}
                className={`flex min-h-14 flex-col items-center justify-center rounded-xl border-2 px-2 text-center ${
                  form.classLevel === c ? 'border-brand-600 bg-brand-50 text-brand-900' : 'border-slate-300 bg-white'
                }`}
              >
                <input type="radio" name="classLevel" className="sr-only" value={c} required checked={form.classLevel === c} onChange={() => setForm({ ...form, classLevel: c })} />
                <span className="font-bold">{c}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {m.isError && <Alert kind="error">{errorMessage(m.error)}</Alert>}
        <Button type="submit" loading={m.isPending}>
          {t.auth.register}
        </Button>
      </form>
      <p className="mt-6 text-center text-slate-700">
        {t.auth.haveAccount}{' '}
        <Link to="/login" className="font-semibold text-brand-800 underline">
          {t.auth.login}
        </Link>
      </p>
    </AuthShell>
  )
}

/** "Send the link again" for someone who hasn't confirmed their email yet. */
function ResendLink({ email }: { email: string }) {
  const m = useMutation({ mutationFn: () => api('/auth/resend-verification', { method: 'POST', json: { email } }) })
  if (m.isSuccess) return <Alert kind="success">If that account needs confirming, a new link is on its way. Check your inbox and spam folder.</Alert>
  return (
    <Button type="button" variant="secondary" loading={m.isPending} onClick={() => m.mutate()}>
      Send the link again
    </Button>
  )
}

/** Shown right after sign-up. */
export function CheckEmail() {
  const email = (useLocation().state as { email?: string } | null)?.email ?? ''
  return (
    <AuthShell title="Check your email">
      <p className="text-slate-700">
        We sent a link to <strong>{email || 'your email'}</strong>. Open it to confirm your address and start learning.
      </p>
      <p className="mt-3 text-sm text-slate-600">It can take a minute. Look in your spam folder too.</p>
      {email && (
        <div className="mt-4">
          <ResendLink email={email} />
        </div>
      )}
      <p className="mt-6 text-center">
        <Link to="/login" className="font-semibold text-brand-800 underline">
          {t.auth.login}
        </Link>
      </p>
    </AuthShell>
  )
}

/** The page the emailed confirmation link opens. */
export function VerifyEmail() {
  const token = useSearchParams()[0].get('token') ?? ''
  const qc = useQueryClient()
  const navigate = useNavigate()
  const m = useMutation({
    mutationFn: () => api('/auth/verify-email', { method: 'POST', json: { token } }),
    onSuccess: async () => {
      qc.clear()
      await qc.fetchQuery({ queryKey: ['me'], queryFn: () => api('/me') })
      navigate('/home', { replace: true })
    },
  })
  // The one-time token is spent by a click, not by page load, so email scanners that open links don't use it up.
  return (
    <AuthShell title="Confirm your email">
      {!token ? (
        <Alert kind="error">This link is incomplete. Open the link from your email again.</Alert>
      ) : (
        <div className="space-y-4">
          <p className="text-slate-700">One tap and you are in.</p>
          {m.isError && <Alert kind="error">{errorMessage(m.error)}</Alert>}
          <Button type="button" loading={m.isPending} onClick={() => m.mutate()}>
            Confirm my email
          </Button>
          {m.isError && (
            <Link to="/login" className="block text-center font-semibold text-brand-800 underline">
              Go to sign in to get a new link
            </Link>
          )}
        </div>
      )}
    </AuthShell>
  )
}

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const m = useMutation({ mutationFn: () => api('/auth/forgot-password', { method: 'POST', json: { email } }) })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    m.mutate()
  }
  return (
    <AuthShell title="Forgot your password?">
      {m.isSuccess ? (
        <Alert kind="success">If there is an account with that email, we sent a link to choose a new password. It works for 1 hour. Check your spam folder too.</Alert>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-slate-700">Enter the email you signed up with and we will send you a link.</p>
          <Field label={t.auth.email}>
            <input className={inputClass} type="email" autoComplete="email" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {m.isError && <Alert kind="error">{errorMessage(m.error)}</Alert>}
          <Button type="submit" loading={m.isPending}>
            Send reset link
          </Button>
          <p className="text-sm text-slate-600">Signed up with a username instead of an email? Ask your teacher or the admin to reset it.</p>
        </form>
      )}
      <p className="mt-6 text-center">
        <Link to="/login" className="font-semibold text-brand-800 underline">
          {t.auth.login}
        </Link>
      </p>
    </AuthShell>
  )
}

export function ResetPassword() {
  const token = useSearchParams()[0].get('token') ?? ''
  const [password, setPassword] = useState('')
  const m = useMutation({ mutationFn: () => api('/auth/reset-password', { method: 'POST', json: { token, password } }) })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    m.mutate()
  }
  return (
    <AuthShell title="Choose a new password">
      {!token ? (
        <Alert kind="error">This link is incomplete. Open the link from your email again.</Alert>
      ) : m.isSuccess ? (
        <div className="space-y-4">
          <Alert kind="success">Your password is changed. You can sign in now.</Alert>
          <Link to="/login" className={buttonClass()}>
            {t.auth.login}
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="New password" hint="At least 6 characters">
            <input className={inputClass} type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {m.isError && <Alert kind="error">{errorMessage(m.error)}</Alert>}
          {m.isError && (
            <Link to="/forgot-password" className="block font-semibold text-brand-800 underline">
              Get a new link
            </Link>
          )}
          <Button type="submit" loading={m.isPending}>
            Save password
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
