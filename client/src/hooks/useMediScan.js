// ==============================================================================
// MediScan Query & Mutation Hooks — Final QMS
// ==============================================================================

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { mediscanService } from '../services/mediscanService';
import { queryKeys } from './queryKeys';

/**
 * Fetch MediScan organizations list with optional search/filter query
 */
export function useMediScanOrganizations(query = {}, options = {}) {
  return useQuery({
    queryKey: queryKeys.mediscan.organizations(query),
    queryFn: async () => {
      const data = await mediscanService.getOrganizations(query);
      if (Array.isArray(data)) return data;
      if (data && Array.isArray(data.organizations)) return data.organizations;
      return [];
    },
    ...options,
  });
}

/**
 * Fetch detailed MediScan organization by webName / slug
 */
export function useMediScanOrganization(orgName, options = {}) {
  return useQuery({
    queryKey: queryKeys.mediscan.organization(orgName),
    queryFn: () => mediscanService.getOrganizationByName(orgName),
    enabled: Boolean(orgName) && (options.enabled !== false),
    ...options,
  });
}

/**
 * Fetch live subscription entitlement for a MediScan organization
 */
export function useMediScanSubscription(orgName, options = {}) {
  return useQuery({
    queryKey: queryKeys.mediscan.subscription(orgName),
    queryFn: () => mediscanService.getOrganizationSubscription(orgName),
    enabled: Boolean(orgName) && (options.enabled !== false),
    ...options,
  });
}

/**
 * Create a new MediScan organization
 */
export function useCreateMediScanOrg(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload) => mediscanService.createOrganization(payload),
    onSuccess: (data, variables, context) => {
      // Invalidate MediScan organizations cache and dashboard metrics
      queryClient.invalidateQueries({ queryKey: queryKeys.mediscan.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Update an existing MediScan organization
 */
export function useUpdateMediScanOrg(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orgName, payload }) => mediscanService.updateOrganization(orgName, payload),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.mediscan.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Toggle MediScan organization active/inactive status
 */
export function useToggleMediScanOrgStatus(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orgName, enabled }) => mediscanService.toggleOrganizationStatus(orgName, enabled),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.mediscan.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Assign or renew a subscription plan for a MediScan organization
 */
export function useAssignMediScanSubscription(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orgName, planId }) => mediscanService.assignSubscription(orgName, planId),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.mediscan.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

/**
 * Delete a MediScan organization
 */
export function useDeleteMediScanOrg(options = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orgName) => mediscanService.deleteOrganization(orgName),
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.mediscan.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      options.onSuccess?.(data, variables, context);
    },
    onError: options.onError,
  });
}

