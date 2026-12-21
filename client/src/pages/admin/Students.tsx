import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api, errorMessage } from '../../lib/api'
import { ErrorState, inputClass, PageHeader, Skeleton } from '../../components/ui'
import { AdminTabs, Pager, Table, Td, Th } from './shared'
import { day, naira, num } from './format'

interface Row {
  id: string
  name: string
  email: string
  classLevel: string | null
  credits: number
  joined: string
  lastActive: string | null
  aiCalls: number
  tokens: number
  costNgn: number
  paidNgn: number
}

export default function AdminStudents() {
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
    queryKey: ['admin', 'students', q, page],
    queryFn: () => api<{ items: Row[]; total: number; pageSize: number }>(`/admin/students?page=${page}${q ? `&q=${encodeURIComponent(q)}` : ''}`),
    placeholderData: (prev) => prev,
  })
  return (
    <div>
      <PageHeader title="Students" subtitle="Everyone who has signed up, with what they have paid and what their AI use costs you." />
      <AdminTabs />
      <input className={`${inputClass} mb-3 max-w-md`} type="search" placeholder="Search by name or email" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search students" />
      {list.isPending ? (
        <Skeleton className="h-64" />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
      ) : (
        <>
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
            </tbody>
          </Table>
          <Pager page={page} pageSize={list.data.pageSize} total={list.data.total} onPage={setPage} />
        </>
      )}
    </div>
  )
}
