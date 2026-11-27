// ==============================================================================
// Dashboard Query Hooks — Final QMS
// ==============================================================================

import { useQuery } from '@tanstack/react-query';
import { dashboardService } from '../services/dashboardService';
import { queryKeys } from './queryKeys';

/**
 * Hook to fetch centralized dashboard summary metrics and product statuses
 */
export function useDashboardSummary(options = {}) {
  return useQuery({
    queryKey: queryKeys.dashboard.summary(),
    queryFn: () => dashboardService.getSummary(),
    ...options,
  });
}

