import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { api, errorMessage } from '../../lib/api'
import { ErrorState, Skeleton } from '../../components/ui'
import { ACTION_LABEL, dayTime } from './format'
import { Page, Pager, Table, Td, Th } from './shared'

interface Row {
  id: string
  action: string
  detail: string
  admin: string
  target: { id: string; name: string } | null
  createdAt: string
}


export default function Activity() {
  const [page, setPage] = useState(1)
  const q = useQuery({ queryKey: ['admin', 'activity', page], queryFn: () => api<{ items: Row[]; total: number; pageSize: number }>(`/admin/activity?page=${page}`), placeholderData: (prev) => prev })
  return (
    <Page title="Activity log" subtitle="Every change made in this console: who did it, to whom, and when.">
      {q.isPending ? (
        <Skeleton className="h-64" />
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : (
        <div className={q.isPlaceholderData ? 'opacity-60' : ''}>
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Admin</Th>
                <Th>Action</Th>
                <Th>Student</Th>
                <Th>Details</Th>
              </tr>
            </thead>
            <tbody>
              {q.data.items.map((r) => (
                <tr key={r.id}>
                  <Td>{dayTime(r.createdAt)}</Td>
                  <Td>{r.admin}</Td>
                  <Td className="font-semibold">{ACTION_LABEL[r.action] ?? r.action}</Td>
                  <Td>
                    {r.target ? (
                      <Link to={`/admin/students/${r.target.id}`} className="text-brand-800 hover:underline">
                        {r.target.name}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </Td>
                  <Td className="max-w-lg truncate text-slate-600">{r.detail}</Td>
                </tr>
              ))}
              {q.data.items.length === 0 && (
                <tr>
                  <Td className="text-slate-500">Nothing has been changed yet.</Td>
                </tr>
              )}
            </tbody>
          </Table>
          <Pager page={page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />
        </div>
      )}
    </Page>
  )
}
