// ==============================================================================
// Subscription Plans Query & Mutation Hooks — Final QMS
// ==============================================================================

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { subscriptionService } from '../services/subscriptionService';
import { queryKeys } from './queryKeys';

/**
 * Fetch common subscription plans list with optional status filter
 */
export function useSubscriptionPlans(status = 'ALL', options = {}) {
  return useQuery({
    queryKey: queryKeys.subscriptions.plans(status),
    queryFn: async () => {
      const data = await subscriptionService.getPlans(status);
      return Array.isArray(data) ? data : [];
    },
    ...options,
  });
}

/**
 * Fetch all active common subscription plans (for organization assignment dropdowns across all products)
 */
export function useActiveSubscriptionPlans(options = {}) {
  return useQuery({
    queryKey: queryKeys.subscriptions.activePlans(),
    queryFn: async () => {
      const data = await subscriptionService.getActivePlans();
      return Array.isArray(data) ? data : [];
    },
    ...options,
  });
}

/**
 * Create a new common subscription plan
 */
export function useCreateSubscriptionPlan(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => subscriptionService.createPlan(payload),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.subscriptions.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Update an existing common subscription plan
 */
export function useUpdateSubscriptionPlan(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => subscriptionService.updatePlan(id, payload),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.subscriptions.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Toggle subscription plan active/inactive status with optimistic updates
 */
export function useToggleSubscriptionPlanStatus(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }) => subscriptionService.togglePlanStatus(id, status),
    onMutate: async ({ id, status }) => {
      // Cancel outgoing refetches so they don't overwrite optimistic update
      await queryClient.cancelQueries({ queryKey: queryKeys.subscriptions.all });

      // Snapshot previous query data for rollback
      const previousQueries = queryClient.getQueriesData({ queryKey: queryKeys.subscriptions.all });

      // Optimistically update cache across all matching subscription queries
      previousQueries.forEach(([key, oldData]) => {
        if (Array.isArray(oldData)) {
          queryClient.setQueryData(
            key,
            oldData.map((plan) => (plan.id === id ? { ...plan, status } : plan))
          );
        }
      });

      return { previousQueries };
    },
    onError: (err, variables, context) => {
      // Safe rollback on error
      if (context?.previousQueries) {
        context.previousQueries.forEach(([key, oldData]) => {
          queryClient.setQueryData(key, oldData);
        });
      }
      options.onError?.(err, variables, context);
    },
    onSuccess: (data, variables, context) => {
      options.onSuccess?.(data, variables, context);
    },
    onSettled: (data, error, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.subscriptions.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSettled?.(data, error, variables, context);
    },
  });
}

/**
 * Delete a subscription plan
 */
export function useDeleteSubscriptionPlan(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => subscriptionService.deletePlan(id),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.subscriptions.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

