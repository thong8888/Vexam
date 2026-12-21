import { QueryClient, keepPreviousData } from '@tanstack/react-query'
import { uiAlert } from '../components/UiDialog'

let last429AlertAt = 0

export function notifyRateLimitIfNeeded(err: any) {
  if (err?.response?.status === 429) {
    const now = Date.now()
    if (now - last429AlertAt > 4000) {
      last429AlertAt = now
      uiAlert('Bạn đang thao tác quá nhanh (429). Vui lòng đợi một lát rồi thử lại.')
    }
  }
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      placeholderData: keepPreviousData,
      refetchOnWindowFocus: false,
      retry: (failureCount, error: any) => {
        const status = error?.response?.status
        if (status === 401 || status === 403 || status === 404 || status === 429) return false
        return failureCount < 1
      },
    },
    mutations: {
      onError: (error: any) => {
        notifyRateLimitIfNeeded(error)
      },
    },
  },
})
