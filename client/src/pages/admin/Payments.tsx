import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api, errorMessage } from '../../lib/api'
import { Alert, ErrorState, inputClass, Skeleton } from '../../components/ui'
import { dayTime, naira, num } from './format'
import { Page, PayStatus, Pager, Table, Td, Th } from './shared'

interface Row {
  id: string
  reference: string
  student: { id: string; name: string; email: string }
  package: string
  credits: number
  amountNgn: number
  status: string
  paidAt: string | null
  createdAt: string
}

export default function AdminPayments() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  useEffect(() => {
    const id = setTimeout(() => {
      setQ(text.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(id)
  }, [text])
  const list = useQuery({
    queryKey: ['admin', 'payments', status, q, page],
    queryFn: () => api<{ items: Row[]; total: number; pageSize: number }>(`/admin/payments?page=${page}${status ? `&status=${status}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`),
    placeholderData: (prev) => prev,
  })
  const recheck = useMutation({
    mutationFn: (id: string) => api<{ reference: string; status: string }>(`/admin/payments/${id}/recheck`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  })
  return (
    <Page title="Payments" subtitle="Every Paystack payment attempt. Credits are added only when a payment shows success.">
      <div className="flex flex-wrap gap-2">
        <input className={`${inputClass} max-w-xs`} type="search" placeholder="Search student or reference" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search payments" />
        <select
          className={`${inputClass} w-auto`}
          value={status}
          aria-label="Filter by status"
          onChange={(e) => {
            setPage(1)
            setParams(e.target.value ? { status: e.target.value } : {})
          }}
        >
          <option value="">All statuses</option>
          <option value="success">Success</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
        </select>
      </div>
      {recheck.isError && <Alert kind="error">{errorMessage(recheck.error)}</Alert>}
      {recheck.isSuccess && <Alert kind="info">Checked with Paystack: this payment is now “{recheck.data.status}”.</Alert>}
      {list.isPending ? (
        <Skeleton className="h-64" />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : (
        <div className={list.isPlaceholderData ? 'opacity-60' : ''}>
          <Table>
            <thead>
              <tr>
                <Th>Started</Th>
                <Th>Student</Th>
                <Th>Bundle</Th>
                <Th right>Credits</Th>
                <Th right>Amount</Th>
                <Th>Status</Th>
                <Th>Paid</Th>
                <Th>Reference</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((p) => (
                <tr key={p.id} className="hover:bg-paper">
                  <Td>{dayTime(p.createdAt)}</Td>
                  <Td>
                    <Link to={`/admin/students/${p.student.id}`} className="font-semibold text-brand-800 hover:underline">
                      {p.student.name}
                    </Link>
                    <span className="block text-xs text-slate-500">{p.student.email}</span>
                  </Td>
                  <Td>{p.package}</Td>
                  <Td right>{num(p.credits)}</Td>
                  <Td right>{naira(p.amountNgn)}</Td>
                  <Td>
                    <PayStatus status={p.status} />
                  </Td>
                  <Td>{dayTime(p.paidAt)}</Td>
                  <Td className="font-mono text-xs text-slate-500">{p.reference}</Td>
                  <Td>
                    {p.status === 'pending' && (
                      <button
                        onClick={() => recheck.mutate(p.id)}
                        disabled={recheck.isPending}
                        className="min-h-9 rounded-lg border border-line px-3 text-sm font-semibold text-brand-800 hover:bg-brand-50 disabled:opacity-50"
                      >
                        {recheck.isPending && recheck.variables === p.id ? 'Checking…' : 'Re-check'}
                      </button>
                    )}
                  </Td>
                </tr>
              ))}
              {list.data.items.length === 0 && (
                <tr>
                  <Td className="text-slate-500">No payments match.</Td>
                </tr>
              )}
            </tbody>
          </Table>
          <Pager page={page} pageSize={list.data.pageSize} total={list.data.total} onPage={setPage} />
        </div>
      )}
    </Page>
  )
}
