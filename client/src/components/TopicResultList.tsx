import { Link } from 'react-router'
import type { TopicResult } from '../lib/types'
import { StatusBadge } from './ui'

const BAR: Record<string, string> = { weak: 'bg-red-500', developing: 'bg-amber-500', strong: 'bg-green-600' }

export function TopicResultList({ topics }: { topics: TopicResult[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {topics.map((t) => (
        <li key={t.slug}>
          <Link to={`/topics/${t.slug}`} className="block py-3">
            <div className="flex items-start justify-between gap-2">
              <span className="font-semibold text-slate-900">{t.title}</span>
              <StatusBadge status={t.status} />
            </div>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full ${BAR[t.status]}`} style={{ width: `${Math.max(4, t.accuracy * 100)}%` }} />
              </div>
              <span className="w-24 text-right text-sm text-slate-600">
                {t.correct} of {t.total} right
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
