// ==============================================================================
// Subscription Plans Frontend Service — QMS
// Common Subscription Plan Management (MediScan & RedCarpet)
// Single Source of Truth in Central PostgreSQL (final_qms schema)
// ==============================================================================

import { apiRequest } from './api';

export const subscriptionService = {
  /**
   * Retrieve common subscription plans with optional status filter
   * @param {string} [status] - Optional filter ('Active', 'Inactive', 'ALL')
   */
  async getPlans(status) {
    const params = new URLSearchParams();
    if (status && status !== 'ALL') params.set('status', status);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    const res = await apiRequest(`/subscriptions/plans${queryString}`);
    return res.data;
  },

  /**
   * Retrieve all active common plans (for organization onboarding dropdowns)
   */
  async getActivePlans() {
    const res = await apiRequest('/subscriptions/plans/active');
    return res.data;
  },

  /**
   * Get single subscription plan by ID
   */
  async getPlanById(id) {
    const res = await apiRequest(`/subscriptions/plans/${id}`);
    return res.data;
  },

  /**
   * Create a new common subscription plan
   * @param {{
   *   name: string,
   *   description?: string,
   *   price: number|string,
   *   validityDuration: number|string,
   *   billingPeriodUnit?: 'Month',
   *   status?: 'Active'|'Inactive'
   * }} payload
   */
  async createPlan(payload) {
    const res = await apiRequest('/subscriptions/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  /**
   * Update an existing common subscription plan
   */
  async updatePlan(id, payload) {
    const res = await apiRequest(`/subscriptions/plans/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  /**
   * Activate or deactivate a subscription plan
   * @param {string} id
   * @param {'Active'|'Inactive'|boolean} statusOrActive
   */
  async togglePlanStatus(id, statusOrActive) {
    const status =
      typeof statusOrActive === 'boolean'
        ? statusOrActive
          ? 'Active'
          : 'Inactive'
        : statusOrActive;

    const res = await apiRequest(`/subscriptions/plans/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return res.data;
  },

  /**
   * Delete an inactive subscription plan (if not in use)
   */
  async deletePlan(id) {
    const res = await apiRequest(`/subscriptions/plans/${id}`, {
      method: 'DELETE',
    });
    return res.data;
  },
};
