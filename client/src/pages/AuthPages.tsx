import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Icon } from '../components/Icon'
import { Logo, Wordmark } from '../components/Logo'
import { Alert, Button, Field, inputClass } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { t } from '../lib/strings'

const CLASSES = [
  { value: 'SS2', enabled: true },
  { value: 'JSS1', enabled: false },
  { value: 'JSS2', enabled: false },
  { value: 'JSS3', enabled: false },
  { value: 'SS1', enabled: false },
  { value: 'SS3', enabled: false },
]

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
    mutationFn: (body: Record<string, string>) => api(path, { method: 'POST', json: body }),
    onSuccess: async () => {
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
        <Button type="submit" loading={m.isPending}>
          {t.auth.login}
        </Button>
      </form>
      <p className="mt-4 text-sm text-slate-600">{t.auth.forgot}</p>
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
  const [form, setForm] = useState({ name: '', email: '', password: '', classLevel: 'SS2' })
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
                key={c.value}
                className={`flex min-h-14 flex-col items-center justify-center rounded-xl border-2 px-2 text-center ${
                  !c.enabled ? 'border-slate-200 bg-slate-100 text-slate-400' : form.classLevel === c.value ? 'border-brand-600 bg-brand-50 text-brand-900' : 'border-slate-300 bg-white'
                }`}
              >
                <input type="radio" name="classLevel" className="sr-only" value={c.value} disabled={!c.enabled} checked={form.classLevel === c.value} onChange={() => setForm({ ...form, classLevel: c.value })} />
                <span className="font-bold">{c.value}</span>
                {!c.enabled && <span className="text-[11px]">{t.auth.comingSoon}</span>}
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
