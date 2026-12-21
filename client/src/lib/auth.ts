import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from './api'

export interface Me {
  id: string
  name: string
  email: string
  role: 'student' | 'admin'
  creditBalance: number
  classLevel: string | null
  nextClass: string | null
  /** A new school year has started since they chose their class. */
  moveUpDue: boolean
}

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await api<Me>('/me')
      } catch (e) {
        if (e instanceof ApiError && (e.statusCode === 401 || e.code === 'account_suspended')) return null
        throw e
      }
    },
    staleTime: 30_000,
  })
}

/** Refresh everything that depends on the credit balance. */
export function useRefreshCredits() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['me'] })
    qc.invalidateQueries({ queryKey: ['credits'] })
  }
}

export const CLASS_LEVELS = ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'] as const

/** Change class (moving up, or fixing a wrong choice); everything class-based refreshes. */
export function useSetClass() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (classLevel: string) => api('/me/class', { method: 'PUT', json: { classLevel } }),
    onSuccess: () => qc.invalidateQueries(),
  })
}
