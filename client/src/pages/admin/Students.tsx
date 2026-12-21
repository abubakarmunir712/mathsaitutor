import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api, errorMessage } from '../../lib/api'
import { ErrorState, inputClass, Skeleton } from '../../components/ui'
import { day, naira, num } from './format'
import { Page, Pager, Table, Td, Th } from './shared'

interface Row {
  id: string
  name: string
  email: string
  classLevel: string | null
  credits: number
  suspended: boolean
  joined: string
  lastActive: string | null
  aiCalls: number
  tokens: number
  costNgn: number
  paidNgn: number
}

const FILTERS = [
  ['all', 'All students'],
  ['paying', 'Have paid'],
  ['nocredits', 'Out of credits'],
  ['suspended', 'Suspended'],
]

export default function AdminStudents() {
  const [params, setParams] = useSearchParams()
  const filter = params.get('filter') ?? 'all'
  const [sort, setSort] = useState('newest')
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
    queryKey: ['admin', 'students', q, filter, sort, page],
    queryFn: () => api<{ items: Row[]; total: number; pageSize: number }>(`/admin/students?page=${page}&filter=${filter}&sort=${sort}${q ? `&q=${encodeURIComponent(q)}` : ''}`),
    placeholderData: (prev) => prev,
  })
  return (
    <Page title="Students" subtitle="Everyone who has signed up, with what they have paid and what their AI use costs you.">
      <div className="flex flex-wrap gap-2">
        <input className={`${inputClass} max-w-xs`} type="search" placeholder="Search by name or email" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search students" />
        <select
          className={`${inputClass} w-auto`}
          value={filter}
          aria-label="Show"
          onChange={(e) => {
            setPage(1)
            setParams(e.target.value === 'all' ? {} : { filter: e.target.value })
          }}
        >
          {FILTERS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select className={`${inputClass} w-auto`} value={sort} aria-label="Sort by" onChange={(e) => setSort(e.target.value)}>
          <option value="newest">Newest first</option>
          <option value="credits">Most credits</option>
          <option value="name">Name A–Z</option>
        </select>
      </div>
      {list.isPending ? (
        <Skeleton className="h-64" />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : (
        <div className={list.isPlaceholderData ? 'opacity-60' : ''}>
          <Table>
            <thead>
              <tr>
                <Th>Student</Th>
                <Th>Class</Th>
                <Th right>Credits</Th>
                <Th right>Paid</Th>
                <Th right>AI requests</Th>
                <Th right>Tokens</Th>
                <Th right>AI cost</Th>
                <Th>Last active</Th>
                <Th>Joined</Th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((s) => (
                <tr key={s.id} className="hover:bg-paper">
                  <Td>
                    <Link to={`/admin/students/${s.id}`} className="font-semibold text-brand-800 hover:underline">
                      {s.name}
                    </Link>
                    {s.suspended && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-900">Suspended</span>}
                    <span className="block text-xs text-slate-500">{s.email}</span>
                  </Td>
                  <Td>{s.classLevel ?? '—'}</Td>
                  <Td right>{num(s.credits)}</Td>
                  <Td right>{naira(s.paidNgn)}</Td>
                  <Td right>{num(s.aiCalls)}</Td>
                  <Td right>{num(s.tokens)}</Td>
                  <Td right>{naira(s.costNgn)}</Td>
                  <Td>{day(s.lastActive)}</Td>
                  <Td>{day(s.joined)}</Td>
                </tr>
              ))}
              {list.data.items.length === 0 && (
                <tr>
                  <Td className="text-slate-500">No students match.</Td>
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
