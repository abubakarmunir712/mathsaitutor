import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { api } from './api'

export function useStartRetest() {
  const navigate = useNavigate()
  return useMutation({
    mutationFn: (topicSlug: string) => api<{ id: string }>('/retests/start', { method: 'POST', json: { topicSlug } }),
    onSuccess: ({ id }) => navigate(`/retest/${id}`),
  })
}
