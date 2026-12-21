import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../../lib/api'
import { useMe } from '../../lib/auth'
import { Alert, Button, Card, ErrorState, Field, inputClass, PageSkeleton } from '../../components/ui'
import { day } from './format'
import { Page, Table, Td, Th } from './shared'

interface A {
  id: string
  name: string
  email: string
  createdAt: string
}

export default function Admins() {
  const qc = useQueryClient()
  const { data: me } = useMe()
  const [email, setEmail] = useState('')
  const q = useQuery({ queryKey: ['admin', 'admins'], queryFn: () => api<A[]>('/admin/admins') })
  const set = (a: A[]) => qc.setQueryData(['admin', 'admins'], a)
  const add = useMutation({
    mutationFn: () => api<A[]>('/admin/admins', { method: 'POST', json: { email } }),
    onSuccess: (a) => {
      set(a)
      setEmail('')
    },
  })
  const remove = useMutation({ mutationFn: (id: string) => api<A[]>(`/admin/admins/${id}`, { method: 'DELETE' }), onSuccess: set })
  if (q.isPending) return <PageSkeleton />
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
  return (
    <Page title="Admins" subtitle="People who can sign in to this console. An admin account can't be used as a student account.">
      <Table>
        <thead>
          <tr>
            <Th>Name</Th>
            <Th>Email</Th>
            <Th>Since</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {q.data.map((a) => (
            <tr key={a.id}>
              <Td className="font-semibold">
                {a.name}
                {a.id === me?.id && <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-xs font-bold text-brand-900">You</span>}
              </Td>
              <Td>{a.email}</Td>
              <Td>{day(a.createdAt)}</Td>
              <Td>
                {a.id !== me?.id && (
                  <button onClick={() => remove.mutate(a.id)} disabled={remove.isPending} className="min-h-9 rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
                    Remove access
                  </button>
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {remove.isError && <Alert kind="error">{errorMessage(remove.error)}</Alert>}
      <Card>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            add.mutate()
          }}
          className="flex flex-wrap items-start gap-3"
        >
          <div className="min-w-64 flex-1">
            <Field label="Make an existing account an admin" hint="They must already have registered. They will then use the admin sign-in, not the student app.">
              <input className={inputClass} type="text" placeholder="their email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
          </div>
          <div className="mt-6">
            <Button type="submit" full={false} loading={add.isPending} disabled={email.trim().length < 3}>
              Add admin
            </Button>
          </div>
        </form>
        {add.isError && <div className="mt-3"><Alert kind="error">{errorMessage(add.error)}</Alert></div>}
      </Card>
    </Page>
  )
}
