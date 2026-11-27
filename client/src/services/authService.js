// ==============================================================================
// Authentication Service
// ==============================================================================

import { apiRequest, tokenStorage } from './api';

export const authService = {
  async login(email, password) {
    const response = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    if (response.data && response.data.token) {
      tokenStorage.set(response.data.token);
    }

    return response.data;
  },

  async logout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    } finally {
      tokenStorage.remove();
    }
  },

  async getCurrentUser() {
    const response = await apiRequest('/auth/me');
    return response.data.admin;
  },
};
