import { QueryClient, keepPreviousData } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      gcTime: 5 * 60_000,
      placeholderData: keepPreviousData,
      refetchOnWindowFocus: false,
      refetchIntervalInBackground: false,
      retry: (failureCount, error: any) => {
        const status = error?.response?.status
        if (status && [401, 403, 404, 429].includes(status)) return false
        return failureCount < 1
      },
    },
  },
})
