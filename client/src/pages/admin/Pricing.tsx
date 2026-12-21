import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Alert, Button, Card, ErrorState, Field, inputClass, PageSkeleton } from '../../components/ui'
import { Page, Table, Td, Th } from './shared'
import { FEATURE_LABEL, naira, num, usd } from './format'

interface Settings {
  mode: 'fixed' | 'metered'
  usdToNgn: number
  nairaPerCredit: number
  markup: number
  minCredits: number
  signupCredits: number
}
interface Model {
  model: string
  label: string
  inputUsdPerM: number
  outputUsdPerM: number
  note: string | null
}
interface Pricing {
  activeModel: string
  activeModelHasPrice: boolean
  settings: Settings
  models: Model[]
  fixedCredits: { tutor: number; tutorPhoto: number; checker: number }
  typical: { feature: string; calls: number; inputTokens: number; outputTokens: number; costUsd: number; costNgn: number; credits: number }[]
}
interface Pkg {
  code: string
  name: string
  credits: number
  priceKobo: number
}

/** Same rule as the server: real cost in naira plus markup, in credits, rounded up. */
const creditsFor = (costUsd: number, s: Settings) => Math.max(s.minCredits, Math.ceil((costUsd * s.usdToNgn * s.markup) / s.nairaPerCredit - 1e-9))

export default function AdminPricing() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['admin', 'pricing'], queryFn: () => api<Pricing>('/admin/pricing') })
  const packages = useQuery({ queryKey: ['credits', 'packages'], queryFn: () => api<Pkg[]>('/credits/packages') })
  const set = (p: Pricing) => qc.setQueryData(['admin', 'pricing'], p)
  if (q.isPending) return <PageSkeleton />
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const d = q.data
  return (
    <Page title="AI pricing" subtitle="Set what the AI costs you and how that turns into credits for students.">
      {!d.activeModelHasPrice && (
        <Alert kind="warn">
          The model in use (<strong>{d.activeModel}</strong>) has no price below, so it is being billed at your dearest model. Add its price.
        </Alert>
      )}
      <BillingCard key={JSON.stringify(d.settings)} d={d} packages={packages.data ?? []} onSaved={set} />
      <ModelsCard d={d} onSaved={set} />
    </Page>
  )
}

function BillingCard({ d, packages, onSaved }: { d: Pricing; packages: Pkg[]; onSaved: (p: Pricing) => void }) {
  const [mode, setMode] = useState(d.settings.mode)
  const [f, setF] = useState({
    usdToNgn: String(d.settings.usdToNgn),
    nairaPerCredit: String(d.settings.nairaPerCredit),
    markup: String(d.settings.markup),
    minCredits: String(d.settings.minCredits),
    signupCredits: String(d.settings.signupCredits),
  })
  const draft: Settings = { mode, usdToNgn: Number(f.usdToNgn), nairaPerCredit: Number(f.nairaPerCredit), markup: Number(f.markup), minCredits: Math.floor(Number(f.minCredits)), signupCredits: Math.floor(Number(f.signupCredits)) }
  const valid = draft.usdToNgn > 0 && draft.nairaPerCredit > 0 && draft.markup >= 0.1 && draft.minCredits >= 1 && draft.signupCredits >= 0
  const save = useMutation({ mutationFn: () => api<Pricing>('/admin/pricing/settings', { method: 'PUT', json: draft }), onSuccess: onSaved })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }
  const perCredit = packages.length ? packages.map((p) => `${p.name} ${naira(p.priceKobo / 100 / p.credits)}`).join(' · ') : null
  const fixed = (feature: string) => (feature === 'checker' ? d.fixedCredits.checker : d.fixedCredits.tutor)
  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold">How credits are charged</h2>
        <p className="text-sm text-slate-600">
          <strong>Metered:</strong> each tutor question or work check costs credits for the tokens it actually used. <strong>Fixed:</strong> a set number of credits per request, whatever the size.
        </p>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex gap-2" role="radiogroup" aria-label="Charging mode">
          {(['metered', 'fixed'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={`min-h-11 rounded-xl border-2 px-4 font-semibold capitalize ${mode === m ? 'border-brand-700 bg-brand-50 text-brand-900' : 'border-line bg-white text-slate-600'}`}
            >
              {m}
            </button>
          ))}
        </div>
        <div className={`grid grid-cols-2 gap-3 lg:grid-cols-4 ${mode === 'fixed' ? 'opacity-50' : ''}`}>
          <Field label="Naira per US dollar" hint="Update when the rate moves">
            <input className={inputClass} type="number" min="1" step="any" value={f.usdToNgn} onChange={(e) => setF({ ...f, usdToNgn: e.target.value })} />
          </Field>
          <Field label="Naira per credit" hint={perCredit ?? 'What one credit sells for'}>
            <input className={inputClass} type="number" min="0.01" step="any" value={f.nairaPerCredit} onChange={(e) => setF({ ...f, nairaPerCredit: e.target.value })} />
          </Field>
          <Field label="Markup (×)" hint="2 = charge double the AI cost">
            <input className={inputClass} type="number" min="0.1" step="any" value={f.markup} onChange={(e) => setF({ ...f, markup: e.target.value })} />
          </Field>
          <Field label="Minimum credits" hint="Charged per request">
            <input className={inputClass} type="number" min="1" step="1" value={f.minCredits} onChange={(e) => setF({ ...f, minCredits: e.target.value })} />
          </Field>
        </div>
        <div className="max-w-xs">
          <Field label="Sign-up bonus (credits)" hint="Free credits a new student gets when they register">
            <input className={inputClass} type="number" min="0" step="1" value={f.signupCredits} onChange={(e) => setF({ ...f, signupCredits: e.target.value })} />
          </Field>
        </div>
        {mode === 'metered' && (
          <p className="rounded-xl bg-paper p-3 text-sm text-slate-700">
            Credits per request = AI cost in ₦ × markup ÷ ₦ per credit, rounded up, never below the minimum. A student is never charged more than they hold.
          </p>
        )}

        <div>
          <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-slate-500">What a typical request would cost (last 30 days of real usage)</h3>
          <Table>
            <thead>
              <tr>
                <Th>Feature</Th>
                <Th right>Avg input</Th>
                <Th right>Avg output</Th>
                <Th right>AI cost</Th>
                <Th right>Credits charged</Th>
                <Th right>Student pays</Th>
                <Th right>You keep</Th>
              </tr>
            </thead>
            <tbody>
              {d.typical.map((t) => {
                const credits = mode === 'fixed' ? fixed(t.feature) : creditsFor(t.costUsd, draft)
                const cost = t.costUsd * draft.usdToNgn
                const paid = credits * draft.nairaPerCredit
                return (
                  <tr key={t.feature}>
                    <Td>{FEATURE_LABEL[t.feature] ?? t.feature}</Td>
                    <Td right>{num(t.inputTokens)}</Td>
                    <Td right>{num(t.outputTokens)}</Td>
                    <Td right>
                      {naira(cost)} <span className="text-xs text-slate-500">({usd(t.costUsd)})</span>
                    </Td>
                    <Td right className="font-bold">
                      {credits}
                    </Td>
                    <Td right>{naira(paid)}</Td>
                    <Td right className={paid - cost >= 0 ? 'text-brand-700' : 'text-red-700'}>
                      {naira(paid - cost)}
                    </Td>
                  </tr>
                )
              })}
              {d.typical.length === 0 && (
                <tr>
                  <Td className="text-slate-500">No tutor or checker requests yet, so there is nothing to average.</Td>
                </tr>
              )}
            </tbody>
          </Table>
          {mode === 'fixed' && (
            <p className="mt-2 text-sm text-slate-600">
              Fixed prices come from the server settings: tutor {d.fixedCredits.tutor}, tutor with photo {d.fixedCredits.tutorPhoto}, work check {d.fixedCredits.checker} credits.
            </p>
          )}
        </div>
        {save.isError && <Alert kind="error">{errorMessage(save.error)}</Alert>}
        {save.isSuccess && <Alert kind="success">Saved. New requests are charged this way from now on.</Alert>}
        <Button type="submit" full={false} loading={save.isPending} disabled={!valid}>
          Save billing settings
        </Button>
      </form>
    </Card>
  )
}

function ModelsCard({ d, onSaved }: { d: Pricing; onSaved: (p: Pricing) => void }) {
  return (
    <Card className="space-y-3">
      <div>
        <h2 className="font-display text-lg font-bold">Model prices</h2>
        <p className="text-sm text-slate-600">
          US dollars per million tokens. Filled in from Google's{' '}
          <a className="font-semibold text-brand-800 underline" href="https://ai.google.dev/gemini-api/docs/pricing" target="_blank" rel="noreferrer">
            Gemini API pricing page
          </a>{' '}
          (paid tier, standard). Thinking tokens count as output. The model in use is set by <code className="rounded bg-paper px-1">GEMINI_MODEL</code> on the server.
        </p>
      </div>
      <div className="space-y-2">
        {d.models.map((m) => (
          <ModelRow key={`${m.model}:${m.inputUsdPerM}:${m.outputUsdPerM}:${m.note}`} m={m} active={m.model === d.activeModel} onSaved={onSaved} />
        ))}
      </div>
      <NewModel onSaved={onSaved} />
    </Card>
  )
}

function ModelRow({ m, active, onSaved }: { m: Model; active: boolean; onSaved: (p: Pricing) => void }) {
  const [input, setInput] = useState(String(m.inputUsdPerM))
  const [output, setOutput] = useState(String(m.outputUsdPerM))
  const [note, setNote] = useState(m.note ?? '')
  const dirty = Number(input) !== m.inputUsdPerM || Number(output) !== m.outputUsdPerM || note !== (m.note ?? '')
  const save = useMutation({
    mutationFn: () => api<Pricing>(`/admin/pricing/models/${encodeURIComponent(m.model)}`, { method: 'PUT', json: { label: m.label, inputUsdPerM: Number(input), outputUsdPerM: Number(output), note: note || null } }),
    onSuccess: onSaved,
  })
  const remove = useMutation({ mutationFn: () => api<Pricing>(`/admin/pricing/models/${encodeURIComponent(m.model)}`, { method: 'DELETE' }), onSuccess: onSaved })
  const err = save.error ?? remove.error
  return (
    <div className={`rounded-xl border p-3 ${active ? 'border-brand-500 bg-brand-50/50' : 'border-line'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{m.label}</span>
        <span className="font-mono text-xs text-slate-500">{m.model}</span>
        {active && <span className="rounded-full bg-brand-700 px-2 py-0.5 text-xs font-bold text-white">in use</span>}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[8rem_8rem_1fr_auto_auto]">
        <Field label="Input $/M">
          <input className={inputClass} type="number" min="0" step="any" value={input} onChange={(e) => setInput(e.target.value)} />
        </Field>
        <Field label="Output $/M">
          <input className={inputClass} type="number" min="0" step="any" value={output} onChange={(e) => setOutput(e.target.value)} />
        </Field>
        <div className="col-span-2 sm:col-span-1">
          <Field label="Note">
            <input className={inputClass} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        <div className="flex items-end">
          <Button full={false} loading={save.isPending} disabled={!dirty || input === '' || output === ''} onClick={() => save.mutate()}>
            Save
          </Button>
        </div>
        <div className="flex items-end">
          <Button variant="ghost" full={false} className="disabled:opacity-40" loading={remove.isPending} disabled={active} onClick={() => remove.mutate()} aria-label={`Remove ${m.label}`}>
            Remove
          </Button>
        </div>
      </div>
      {err && <p className="mt-2 text-sm text-red-700">{errorMessage(err)}</p>}
    </div>
  )
}

const EMPTY_MODEL = { model: '', label: '', input: '', output: '' }

function NewModel({ onSaved }: { onSaved: (p: Pricing) => void }) {
  const [open, setOpen] = useState(false)
  const [f, setF] = useState(EMPTY_MODEL)
  const close = () => {
    setOpen(false)
    setF(EMPTY_MODEL)
  }
  const add = useMutation({
    mutationFn: () => api<Pricing>(`/admin/pricing/models/${encodeURIComponent(f.model.trim())}`, { method: 'PUT', json: { label: f.label.trim() || f.model.trim(), inputUsdPerM: Number(f.input), outputUsdPerM: Number(f.output) } }),
    onSuccess: (p) => {
      onSaved(p)
      close()
    },
  })
  if (!open)
    return (
      <Button variant="secondary" full={false} onClick={() => setOpen(true)}>
        Add a model
      </Button>
    )
  return (
    <form
      className="grid grid-cols-2 gap-2 rounded-xl border border-dashed border-line p-3 sm:grid-cols-[1fr_1fr_8rem_8rem_auto]"
      onSubmit={(e) => {
        e.preventDefault()
        add.mutate()
      }}
    >
      <Field label="Model id">
        <input className={inputClass} value={f.model} placeholder="gemini-…" onChange={(e) => setF({ ...f, model: e.target.value })} required />
      </Field>
      <Field label="Name">
        <input className={inputClass} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} />
      </Field>
      <Field label="Input $/M">
        <input className={inputClass} type="number" min="0" step="any" value={f.input} onChange={(e) => setF({ ...f, input: e.target.value })} required />
      </Field>
      <Field label="Output $/M">
        <input className={inputClass} type="number" min="0" step="any" value={f.output} onChange={(e) => setF({ ...f, output: e.target.value })} required />
      </Field>
      <div className="col-span-2 flex items-end gap-2 sm:col-span-1">
        <Button type="submit" full={false} loading={add.isPending}>
          Add
        </Button>
        <Button type="button" variant="ghost" full={false} onClick={close}>
          Cancel
        </Button>
      </div>
      {add.isError && <p className="col-span-full text-sm text-red-700">{errorMessage(add.error)}</p>}
    </form>
  )
}
