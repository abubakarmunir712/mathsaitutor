import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Alert, Button, Card, Field, inputClass } from '../../components/ui'
import { num } from './format'
import { Page } from './shared'

const AUDIENCES = [
  ['zero', 'Students with no credits left', 'Everyone who has run out.'],
  ['low', 'Students running low', 'Anyone with a small balance (set the limit below).'],
  ['new', 'New students', 'Joined in the last 7 days.'],
  ['active', 'Active students', 'Used the tutor or checker in the last 30 days.'],
  ['paying', 'Paying students', 'Have bought credits at least once.'],
  ['all', 'Every student', 'All active (not suspended) students.'],
] as const

type Audience = (typeof AUDIENCES)[number][0]

interface Count {
  recipients: number
  granted: boolean
}

export default function CreditTools() {
  const qc = useQueryClient()
  const [audience, setAudience] = useState<Audience>('zero')
  const [maxBalance, setMaxBalance] = useState('5')
  const [amount, setAmount] = useState('10')
  const [note, setNote] = useState('')
  const [confirming, setConfirming] = useState(false)
  const body = { audience, maxBalance: Math.max(0, Math.floor(Number(maxBalance)) || 0), amount: Math.floor(Number(amount)) || 0, note: note.trim() || 'Gift from the team' }
  const count = useQuery({
    queryKey: ['admin', 'bulk-count', audience, body.maxBalance],
    queryFn: () => api<Count>('/admin/credits/bulk', { method: 'POST', json: { ...body, amount: 1, dryRun: true } }),
  })
  const give = useMutation({
    mutationFn: () => api<Count>('/admin/credits/bulk', { method: 'POST', json: { ...body, dryRun: false } }),
    onSuccess: () => {
      setConfirming(false)
      qc.invalidateQueries({ queryKey: ['admin'] })
    },
  })
  const n = count.data?.recipients ?? 0
  const valid = body.amount >= 1 && body.amount <= 1000 && n > 0
  return (
    <Page title="Give credits" subtitle="Reward or help a whole group at once. To change one student's credits, open their profile.">
      <Card className="space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-slate-700">Who gets them?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {AUDIENCES.map(([value, title, text]) => (
              <label key={value} className={`flex cursor-pointer gap-3 rounded-xl border-2 p-3 ${audience === value ? 'border-brand-700 bg-brand-50' : 'border-line'}`}>
                <input
                  type="radio"
                  name="audience"
                  className="mt-1 h-4 w-4 accent-[#08733d]"
                  checked={audience === value}
                  onChange={() => {
                    setAudience(value)
                    setConfirming(false)
                    give.reset()
                  }}
                />
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-sm text-slate-600">{text}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            setConfirming(true)
          }}
          className="space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            {audience === 'low' && (
              <Field label="Balance of at most">
                <input className={inputClass} type="number" min="0" max="1000" step="1" value={maxBalance} onChange={(e) => setMaxBalance(e.target.value)} />
              </Field>
            )}
            <Field label="Credits each" hint="Up to 1,000">
              <input className={inputClass} type="number" min="1" max="1000" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </Field>
            <div className={audience === 'low' ? '' : 'sm:col-span-2'}>
              <Field label="Reason" hint="Shown in each student's credit history">
                <input className={inputClass} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Exam season gift" required minLength={2} />
              </Field>
            </div>
          </div>
          <p className="rounded-xl bg-paper p-3 text-sm text-slate-700" aria-live="polite">
            {count.isPending ? 'Counting…' : count.isError ? errorMessage(count.error) : n === 0 ? 'No students match this group right now.' : `${num(n)} student${n === 1 ? '' : 's'} would get ${num(body.amount)} credit${body.amount === 1 ? '' : 's'} each, ${num(n * body.amount)} in total.`}
          </p>
          {!confirming ? (
            <Button type="submit" full={false} disabled={!valid || note.trim().length < 2}>
              Review
            </Button>
          ) : (
            <Alert kind="warn">
              <p className="mb-3 font-semibold">
                Give {num(body.amount)} credits to {num(n)} student{n === 1 ? '' : 's'}? This can't be undone in one step.
              </p>
              <div className="flex gap-2">
                <Button type="button" full={false} loading={give.isPending} onClick={() => give.mutate()}>
                  Yes, give credits
                </Button>
                <Button type="button" variant="ghost" full={false} onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
              </div>
            </Alert>
          )}
        </form>
        {give.isError && <Alert kind="error">{errorMessage(give.error)}</Alert>}
        {give.isSuccess && <Alert kind="success">Done. {num(give.data.recipients)} students received credits. It is recorded in the activity log.</Alert>}
      </Card>
    </Page>
  )
}
