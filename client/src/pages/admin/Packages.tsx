import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Alert, Button, Card, ErrorState, Field, inputClass, PageSkeleton } from '../../components/ui'
import { naira, num } from './format'
import { Page } from './shared'

interface Pkg {
  id: string
  code: string
  name: string
  credits: number
  priceNgn: number
  nairaPerCredit: number
  active: boolean
  sortOrder: number
  sold: number
  revenueNgn: number
}

export default function AdminBundles() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['admin', 'packages'], queryFn: () => api<Pkg[]>('/admin/packages') })
  const set = (p: Pkg[]) => {
    qc.setQueryData(['admin', 'packages'], p)
    qc.invalidateQueries({ queryKey: ['credits', 'packages'] })
  }
  if (q.isPending) return <PageSkeleton />
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
  return (
    <Page title="Credit bundles" subtitle="What students can buy on the Credits page. Hidden bundles stay in your records but can't be bought.">
      <div className="space-y-3">
        {q.data.map((p) => (
          <BundleRow key={`${p.id}:${p.name}:${p.credits}:${p.priceNgn}:${p.active}:${p.sortOrder}`} p={p} onSaved={set} />
        ))}
      </div>
      <NewBundle onSaved={set} next={q.data.length + 1} />
    </Page>
  )
}

function BundleRow({ p, onSaved }: { p: Pkg; onSaved: (p: Pkg[]) => void }) {
  const [f, setF] = useState({ name: p.name, credits: String(p.credits), price: String(p.priceNgn), sort: String(p.sortOrder), active: p.active })
  const credits = Math.floor(Number(f.credits))
  const price = Number(f.price)
  const valid = f.name.trim().length >= 2 && credits >= 1 && price >= 50
  const dirty = f.name !== p.name || credits !== p.credits || price !== p.priceNgn || Number(f.sort) !== p.sortOrder || f.active !== p.active
  const save = useMutation({
    mutationFn: () => api<Pkg[]>(`/admin/packages/${p.id}`, { method: 'PUT', json: { name: f.name.trim(), credits, priceNgn: price, active: f.active, sortOrder: Math.floor(Number(f.sort)) || 0 } }),
    onSuccess: onSaved,
  })
  return (
    <Card className={p.active ? '' : 'opacity-75'}>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          save.mutate()
        }}
        className="space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-xs text-slate-500">{p.code}</p>
          <p className="text-sm text-slate-600">
            Sold {p.sold} · {naira(p.revenueNgn)} earned
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-[1fr_8rem_9rem_7rem_auto]">
          <div className="col-span-2 lg:col-span-1">
            <Field label="Name">
              <input className={inputClass} value={f.name} maxLength={40} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
          </div>
          <Field label="Credits">
            <input className={inputClass} type="number" min="1" step="1" value={f.credits} onChange={(e) => setF({ ...f, credits: e.target.value })} />
          </Field>
          <Field label="Price (₦)" hint={valid ? `${naira(price / credits)} per credit` : undefined}>
            <input className={inputClass} type="number" min="50" step="any" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
          </Field>
          <Field label="Order">
            <input className={inputClass} type="number" min="0" step="1" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })} />
          </Field>
          <label className="flex min-h-12 items-center gap-2 self-start font-semibold lg:mt-6">
            <input type="checkbox" className="h-5 w-5 accent-[#08733d]" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
            Visible
          </label>
        </div>
        {save.isError && <Alert kind="error">{errorMessage(save.error)}</Alert>}
        <Button type="submit" full={false} loading={save.isPending} disabled={!dirty || !valid}>
          Save
        </Button>
      </form>
    </Card>
  )
}

function NewBundle({ onSaved, next }: { onSaved: (p: Pkg[]) => void; next: number }) {
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ code: '', name: '', credits: '', price: '' })
  const add = useMutation({
    mutationFn: () => api<Pkg[]>('/admin/packages', { method: 'POST', json: { code: f.code.trim().toLowerCase(), name: f.name.trim(), credits: Math.floor(Number(f.credits)), priceNgn: Number(f.price), active: true, sortOrder: next } }),
    onSuccess: (p) => {
      onSaved(p)
      setOpen(false)
      setF({ code: '', name: '', credits: '', price: '' })
    },
  })
  if (!open)
    return (
      <Button variant="secondary" full={false} onClick={() => setOpen(true)}>
        Add a bundle
      </Button>
    )
  return (
    <Card>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          add.mutate()
        }}
        className="space-y-3"
      >
        <h2 className="font-display text-lg font-bold">New bundle</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Field label="Code" hint="Short id, e.g. term-pass">
            <input className={inputClass} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} required />
          </Field>
          <Field label="Name">
            <input className={inputClass} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          </Field>
          <Field label="Credits">
            <input className={inputClass} type="number" min="1" step="1" value={f.credits} onChange={(e) => setF({ ...f, credits: e.target.value })} required />
          </Field>
          <Field label="Price (₦)" hint={Number(f.credits) > 0 && Number(f.price) > 0 ? `${naira(Number(f.price) / Number(f.credits))} per credit (${num(Number(f.credits))} credits)` : undefined}>
            <input className={inputClass} type="number" min="50" step="any" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} required />
          </Field>
        </div>
        {add.isError && <Alert kind="error">{errorMessage(add.error)}</Alert>}
        <div className="flex gap-2">
          <Button type="submit" full={false} loading={add.isPending}>
            Add bundle
          </Button>
          <Button type="button" variant="ghost" full={false} onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  )
}
