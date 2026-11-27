// ==============================================================================
// OrderEasy Query & Mutation Hooks — Final QMS
// ==============================================================================

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { orderEasyService } from '../services/orderEasyService';
import { queryKeys } from './queryKeys';

/**
 * Fetch OrderEasy organizations/businesses list with optional query
 */
export function useOrderEasyOrganizations(query = {}, options = {}) {
  return useQuery({
    queryKey: queryKeys.ordereasy.organizations(query),
    queryFn: async () => {
      const data = await orderEasyService.getOrganizations(query);
      if (Array.isArray(data)) return data;
      if (data && Array.isArray(data.organizations)) return data.organizations;
      return [];
    },
    ...options,
  });
}

/**
 * Fetch detailed OrderEasy organization by ID
 */
export function useOrderEasyOrganization(id, options = {}) {
  return useQuery({
    queryKey: queryKeys.ordereasy.organization(id),
    queryFn: () => orderEasyService.getOrganizationById(id),
    enabled: Boolean(id) && (options.enabled !== false),
    ...options,
  });
}

/**
 * Fetch live OrderEasy connection status
 */
export function useOrderEasyStatus(options = {}) {
  return useQuery({
    queryKey: queryKeys.ordereasy.status(),
    queryFn: () => orderEasyService.getStatus(),
    staleTime: 30000,
    ...options,
  });
}

/**
 * Onboard / Create a new OrderEasy business
 */
export function useCreateOrderEasyOrg(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => orderEasyService.createOrganization(payload),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ordereasy.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Reset shop admin credentials or change username/password/phone
 */
export function useResetOrderEasyCredentials(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => orderEasyService.resetCredentials(payload),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ordereasy.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Manually unlock locked admin account
 */
export function useUnlockOrderEasyAccount(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (identifier) => orderEasyService.unlockAccount(identifier),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ordereasy.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Assign or renew a subscription plan for an OrderEasy business
 */
export function useAssignOrderEasySubscription(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, planId }) => orderEasyService.updateSubscription(id, { planId }),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ordereasy.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Delete OrderEasy business
 */
export function useDeleteOrderEasyOrg(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => orderEasyService.deleteOrganization(id),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ordereasy.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

// ==============================================================================
// OrderEasy Subscription Plans Hooks
// ==============================================================================

/**
 * Fetch all OrderEasy subscription plans with optional status filter
 */
export function useOrderEasyPlans(status = 'ALL', options = {}) {
  return useQuery({
    queryKey: queryKeys.ordereasy.plans(status),
    queryFn: () => orderEasyService.getPlans(status),
    ...options,
  });
}

/**
 * Fetch active OrderEasy plans (for organization onboarding & renewals)
 */
export function useActiveOrderEasyPlans(options = {}) {
  return useQuery({
    queryKey: queryKeys.ordereasy.activePlans(),
    queryFn: () => orderEasyService.getActivePlans(),
    ...options,
  });
}

/**
 * Create a new OrderEasy subscription plan
 */
export function useCreateOrderEasyPlan(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => orderEasyService.createPlan(payload),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ordereasy.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Update an existing OrderEasy subscription plan
 */
export function useUpdateOrderEasyPlan(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => orderEasyService.updatePlan(id, payload),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ordereasy.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Toggle OrderEasy plan active/inactive status
 */
export function useToggleOrderEasyPlanStatus(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }) => orderEasyService.togglePlanStatus(id, status),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ordereasy.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Delete an OrderEasy subscription plan
 */
export function useDeleteOrderEasyPlan(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => orderEasyService.deletePlan(id),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ordereasy.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

