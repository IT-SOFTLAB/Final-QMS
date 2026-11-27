// ==============================================================================
// RedCarpet Query & Mutation Hooks — Final QMS
// ==============================================================================

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { redcarpetService } from '../services/redcarpetService';
import { queryKeys } from './queryKeys';

/**
 * Fetch RedCarpet organizations/businesses list with optional query
 */
export function useRedCarpetOrganizations(query = {}, options = {}) {
  return useQuery({
    queryKey: queryKeys.redcarpet.organizations(query),
    queryFn: async () => {
      const data = await redcarpetService.getOrganizations(query);
      if (Array.isArray(data)) return data;
      if (data && Array.isArray(data.organizations)) return data.organizations;
      return [];
    },
    ...options,
  });
}

/**
 * Fetch detailed RedCarpet organization by ID
 */
export function useRedCarpetOrganization(id, options = {}) {
  return useQuery({
    queryKey: queryKeys.redcarpet.organization(id),
    queryFn: () => redcarpetService.getOrganizationById(id),
    enabled: Boolean(id) && (options.enabled !== false),
    ...options,
  });
}

/**
 * Create a new RedCarpet business
 */
export function useCreateRedCarpetOrg(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => redcarpetService.createOrganization(payload),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.redcarpet.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Update an existing RedCarpet business
 */
export function useUpdateRedCarpetOrg(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => redcarpetService.updateOrganization(id, payload),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.redcarpet.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Toggle RedCarpet organization active/inactive status
 */
export function useToggleRedCarpetOrgStatus(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, enabled }) => redcarpetService.toggleOrganizationStatus(id, enabled),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.redcarpet.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Assign or renew a subscription plan for a RedCarpet business
 */
export function useAssignRedCarpetSubscription(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, planId }) => redcarpetService.assignSubscription(id, planId),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.redcarpet.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Delete a RedCarpet business
 */
export function useDeleteRedCarpetOrg(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => redcarpetService.deleteOrganization(id),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.redcarpet.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

