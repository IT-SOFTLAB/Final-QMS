// ==============================================================================
// OrderEasy Frontend Service — Final QMS
// Client API layer for OrderEasy Organizations & Dedicated Subscription Plans
// ==============================================================================

import { apiRequest } from './api';

export const orderEasyService = {
  // --- Diagnostics ---
  async getStatus() {
    const res = await apiRequest('/ordereasy/status');
    return res.data;
  },

  // --- Organization / Business Management ---
  async getOrganizations(query = {}) {
    const searchParams = new URLSearchParams(query);
    const queryString = searchParams.toString() ? `?${searchParams.toString()}` : '';
    const res = await apiRequest(`/ordereasy/organizations${queryString}`);
    return res.data;
  },

  async getOrganizationById(id) {
    const res = await apiRequest(`/ordereasy/organizations/${encodeURIComponent(id)}`);
    return res.data;
  },

  async createOrganization(payload) {
    const res = await apiRequest('/ordereasy/organizations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async resetCredentials(payload) {
    const res = await apiRequest('/ordereasy/organizations/reset-credentials', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async unlockAccount(identifier) {
    const res = await apiRequest('/ordereasy/organizations/unlock', {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    });
    return res.data;
  },

  async updateSubscription(id, payload) {
    const res = await apiRequest(`/ordereasy/organizations/${encodeURIComponent(id)}/subscription`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async deleteOrganization(id) {
    const res = await apiRequest(`/ordereasy/organizations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return res.data;
  },

  // --- Dedicated OrderEasy Subscription Plans ---
  async getActivePlans() {
    const res = await apiRequest('/ordereasy/plans/active');
    return res.data;
  },

  async getPlans(status = 'ALL') {
    const queryString = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
    const res = await apiRequest(`/ordereasy/plans${queryString}`);
    return res.data;
  },

  async createPlan(payload) {
    const res = await apiRequest('/ordereasy/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updatePlan(id, payload) {
    const res = await apiRequest(`/ordereasy/plans/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async togglePlanStatus(id, status) {
    const res = await apiRequest(`/ordereasy/plans/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return res.data;
  },

  async deletePlan(id) {
    const res = await apiRequest(`/ordereasy/plans/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return res.data;
  },
};

