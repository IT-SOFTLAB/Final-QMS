// ==============================================================================
// MediScan Frontend Service — QMS
// Unified adapter connecting QMS client to MediScan management endpoints
// ==============================================================================

import { apiRequest } from './api';

export const mediscanService = {
  /**
   * Health and configuration check for MediScan integration
   */
  async getStatus() {
    const res = await apiRequest('/mediscan/status');
    return res.data;
  },

  /**
   * Get list of MediScan organizations with optional query filters
   */
  async getOrganizations(query = {}) {
    const searchParams = new URLSearchParams(query);
    const queryString = searchParams.toString() ? `?${searchParams.toString()}` : '';
    const res = await apiRequest(`/mediscan/organizations${queryString}`);
    return res.data;
  },

  /**
   * Get single MediScan organization details by webName / slug
   */
  async getOrganizationByName(orgName) {
    const res = await apiRequest(`/mediscan/organizations/${encodeURIComponent(orgName)}`);
    return res.data;
  },

  /**
   * Get live subscription entitlement info for an organization
   */
  async getOrganizationSubscription(webName) {
    const res = await apiRequest(`/mediscan/organizations/${encodeURIComponent(webName)}/subscription`);
    return res.data;
  },

  /**
   * Get billing transactions for an organization
   */
  async getTransactions(webName, query = {}) {
    const searchParams = new URLSearchParams(query);
    const queryString = searchParams.toString() ? `?${searchParams.toString()}` : '';
    const res = await apiRequest(`/mediscan/organizations/${encodeURIComponent(webName)}/transactions${queryString}`);
    return res.data;
  },

  /**
   * Create a new MediScan organization with central subscription assignment
   */
  async createOrganization(payload) {
    const res = await apiRequest('/mediscan/organizations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  /**
   * Update MediScan organization details
   */
  async updateOrganization(orgName, payload) {
    const res = await apiRequest(`/mediscan/organizations/${encodeURIComponent(orgName)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  /**
   * Toggle organization active/inactive status
   */
  async toggleOrganizationStatus(orgName, enabled) {
    const res = await apiRequest(`/mediscan/organizations/${encodeURIComponent(orgName)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    });
    return res.data;
  },

  /**
   * Assign or renew a subscription plan for an organization
   */
  async assignSubscription(orgName, planId) {
    const res = await apiRequest(`/mediscan/organizations/${encodeURIComponent(orgName)}/subscription`, {
      method: 'PUT',
      body: JSON.stringify({ planId }),
    });
    return res.data;
  },

  /**
   * Delete organization from MediScan (destructive)
   */
  async deleteOrganization(orgName) {
    const res = await apiRequest(`/mediscan/organizations/${encodeURIComponent(orgName)}`, {
      method: 'DELETE',
    });
    return res.data;
  },
};
