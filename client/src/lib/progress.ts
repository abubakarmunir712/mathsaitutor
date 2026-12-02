import { useQuery } from '@tanstack/react-query'
import type { Status } from '../components/ui'
import { api } from './api'

export interface TopicStat {
  slug: string
  title: string
  classLevel: string
  status: Status
  score: number
  correct: number
  attempts: number
}

export interface Summary {
  credits: number
  testsTaken: number
  diagnosticsTaken: number
  retestsTaken: number
  lessonsCompleted: number
  diagnosticInProgress: string | null
  strengths: TopicStat[]
  developing: TopicStat[]
  weaknesses: TopicStat[]
  nextStep: {
    slug: string
    title: string
    kind: 'foundation' | 'weak' | 'check' | 'developing'
    reason: string
    status: Status
    lesson: { id: string; title: string; completed: boolean } | null
    nextAction: 'lesson' | 'retest'
  } | null
  recent: {
    checks: { id: string; title: string; outcome: 'unreadable' | 'correct' | 'mistake'; createdAt: string }[]
    tutor: { id: string; title: string; createdAt: string }[]
  }
}

export interface HistoryPoint {
  id: string
  kind: 'diagnostic' | 'retest'
  date: string
  percent: number
  topic: { slug: string; title: string } | null
  scoreBefore: number | null
  scoreAfter: number | null
}

export const useSummary = () => useQuery({ queryKey: ['progress', 'summary'], queryFn: () => api<Summary>('/progress/summary') })
export const useHistory = () => useQuery({ queryKey: ['progress', 'history'], queryFn: () => api<HistoryPoint[]>('/progress/history') })
