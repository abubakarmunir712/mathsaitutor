import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from './api'

export interface Me {
  id: string
  name: string
  email: string
  role: 'student' | 'admin'
  creditBalance: number
  classLevel: string | null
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
