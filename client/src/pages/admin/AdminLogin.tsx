import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Logo } from '../../components/Logo'
import { Alert, Button, Field, inputClass } from '../../components/ui'
import { api, errorMessage } from '../../lib/api'
import type { Me } from '../../lib/auth'

/** Separate sign-in for administrators. Student accounts are turned away. */
export default function AdminLogin() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', password: '' })
  const login = useMutation({
    mutationFn: async () => {
      await api('/auth/login', { method: 'POST', json: form })
      const me = await api<Me>('/me')
      if (me.role !== 'admin') {
        await api('/auth/logout', { method: 'POST' }).catch(() => undefined)
        throw new Error('This account is not an administrator. Students sign in on the main page.')
      }
      return me
    },
    onSuccess: (me) => {
      qc.clear()
      qc.setQueryData(['me'], me)
      navigate('/admin', { replace: true })
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    login.mutate()
  }
  return (
    <div className="grid-ink flex min-h-dvh items-center justify-center bg-ink px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center text-white">
          <Logo className="h-14 w-14" />
          <h1 className="mt-3 font-display text-2xl font-extrabold">Admin console</h1>
          <p className="text-sm text-slate-300">Maths AI Bridge · staff only</p>
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-2xl bg-white p-5 shadow-xl">
          <Field label="Email">
            <input className={inputClass} type="text" autoComplete="username" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </Field>
          <Field label="Password">
            <input className={inputClass} type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </Field>
          {login.isError && <Alert kind="error">{errorMessage(login.error)}</Alert>}
          <Button type="submit" loading={login.isPending}>
            Sign in
          </Button>
        </form>
      </div>
    </div>
  )
}
