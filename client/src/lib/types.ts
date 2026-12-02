import type { Status } from '../components/ui'

export interface PublicQuestion {
  id: string
  type: 'mcq' | 'short_answer'
  prompt: string
  options: string[] | null
  difficulty: number
  topic?: { slug: string; title: string }
}

export interface ReviewItem extends PublicQuestion {
  yourAnswer: string
  isCorrect: boolean
  correctAnswer: string
  explanation: string
}

export interface TopicResult {
  topicId: string
  slug: string
  title: string
  correct: number
  total: number
  accuracy: number
  status: Exclude<Status, 'untested'>
}

export interface TopicSummary {
  id: string
  slug: string
  title: string
  description: string
  classLevel: string
  strand: string
  diagnostic: boolean
  lessonId: string | null
  mastery: { score: number; status: Status; attempts: number }
  prerequisites: string[]
}
