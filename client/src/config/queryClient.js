// ==============================================================================
// TanStack Query (React Query v5) Client Configuration — Final QMS
// Centralized server-state management with sensible caching and retry policies
// ==============================================================================

import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Data is considered fresh for 5 minutes to avoid redundant remote roundtrips
      staleTime: 5 * 60 * 1000,
      // Unused/inactive query cache data garbage collected after 15 minutes
      gcTime: 15 * 60 * 1000,
      // Avoid excessive refetching on window focus to save bandwidth
      refetchOnWindowFocus: false,
      // Do not refetch on mount if data is already in cache
      refetchOnMount: false,
      refetchOnReconnect: true,
      // Retry policy: Never retry 401/403 auth errors or client 4xx validation errors;
      // retry transient server/network errors at most 1 time.
      retry: (failureCount, error) => {
        if (error?.status === 401 || error?.status === 403) return false;
        if (error?.status >= 400 && error?.status < 500) return false;
        return failureCount < 1;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

