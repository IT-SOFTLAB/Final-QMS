// ==============================================================================
// RedCarpet Frontend Service
// ==============================================================================

import { apiRequest } from './api';

export const redcarpetService = {
  async getStatus() {
    const res = await apiRequest('/redcarpet/status');
    return res.data;
  },

  async getOrganizations(query = {}) {
    const searchParams = new URLSearchParams(query);
    const queryString = searchParams.toString() ? `?${searchParams.toString()}` : '';
    const res = await apiRequest(`/redcarpet/organizations${queryString}`);
    return res.data;
  },

  async getOrganizationById(id) {
    const res = await apiRequest(`/redcarpet/organizations/${id}`);
    return res.data;
  },

  async createOrganization(payload) {
    const res = await apiRequest('/redcarpet/organizations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updateOrganization(id, payload) {
    const res = await apiRequest(`/redcarpet/organizations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async deleteOrganization(id) {
    const res = await apiRequest(`/redcarpet/organizations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return res.data;
  },

  async toggleOrganizationStatus(id, enabled) {
    const res = await apiRequest(`/redcarpet/organizations/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    });
    return res.data;
  },

  async updateSubscription(id, payload) {
    const res = await apiRequest(`/redcarpet/organizations/${encodeURIComponent(id)}/subscription`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async assignSubscription(id, planId) {
    const res = await apiRequest(`/redcarpet/organizations/${encodeURIComponent(id)}/subscription`, {
      method: 'PUT',
      body: JSON.stringify({ planId }),
    });
    return res.data;
  },
};
