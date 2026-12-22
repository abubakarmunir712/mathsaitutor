import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Alert, Button, Card, ErrorState, Field, PageSkeleton } from '../../components/ui'
import { Page } from './shared'

interface Policy {
  mode: 'all' | 'only'
  allowed: string[]
}

const COMMON = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com']
const split = (text: string) => text.split(/[\s,;]+/).filter(Boolean)

/** Who is allowed to create a student account. Existing students are never affected. */
export default function Signups() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['admin', 'signup-policy'], queryFn: () => api<Policy>('/admin/signup-policy') })
  const [mode, setMode] = useState<Policy['mode']>('all')
  const [text, setText] = useState('')
  useEffect(() => {
    if (q.data) {
      setMode(q.data.mode)
      setText(q.data.allowed.join('\n'))
    }
  }, [q.data])
  const save = useMutation({
    mutationFn: () => api<Policy>('/admin/signup-policy', { method: 'PUT', json: { mode, allowed: split(text) } }),
    onSuccess: (p) => qc.setQueryData(['admin', 'signup-policy'], p),
  })
  if (q.isPending) return <PageSkeleton />
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const entries = split(text).map((e) => e.toLowerCase().replace(/^@/, ''))
  const toggle = (d: string) => setText(entries.includes(d) ? entries.filter((e) => e !== d).join('\n') : [...entries, d].join('\n'))
  return (
    <Page title="Sign-ups" subtitle="Choose which email addresses can create a student account. Students who already have an account are not affected.">
      <Card>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            save.mutate()
          }}
          className="space-y-5"
        >
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-semibold text-slate-700">Who can sign up</legend>
            {[
              { v: 'all', label: 'Anyone with an email address' },
              { v: 'only', label: 'Only these email providers' },
            ].map((o) => (
              <label key={o.v} className={`flex min-h-12 items-center gap-3 rounded-xl border-2 px-4 ${mode === o.v ? 'border-brand-600 bg-brand-50' : 'border-slate-300 bg-white'}`}>
                <input type="radio" name="mode" checked={mode === o.v} onChange={() => setMode(o.v as Policy['mode'])} />
                <span className="font-semibold">{o.label}</span>
              </label>
            ))}
          </fieldset>
          {mode === 'only' && (
            <>
              <div>
                <p className="mb-2 text-sm font-semibold text-slate-700">Quick add</p>
                <div className="flex flex-wrap gap-2">
                  {COMMON.map((d) => (
                    <button key={d} type="button" onClick={() => toggle(d)} className={`min-h-9 rounded-full border-2 px-3 text-sm font-semibold ${entries.includes(d) ? 'border-brand-600 bg-brand-50 text-brand-900' : 'border-slate-300'}`}>
                      @{d}
                    </button>
                  ))}
                </div>
              </div>
              <Field label="Allowed emails" hint="One per line or separated by commas. A domain like gmail.com allows every address ending @gmail.com; a full address like teacher@school.ng allows just that one.">
                <textarea className="block min-h-32 w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100" value={text} onChange={(e) => setText(e.target.value)} placeholder={'gmail.com\nyahoo.com'} />
              </Field>
            </>
          )}
          {save.isError && <Alert kind="error">{errorMessage(save.error)}</Alert>}
          {save.isSuccess && <Alert kind="success">Saved. New sign-ups follow this rule straight away.</Alert>}
          <Button type="submit" full={false} loading={save.isPending}>
            Save
          </Button>
        </form>
      </Card>
    </Page>
  )
}
