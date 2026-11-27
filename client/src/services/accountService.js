// ==============================================================================
// Account Settings Frontend Service
// ==============================================================================

import { apiRequest, tokenStorage } from './api';

export const accountService = {
  async updateProfile(name, email) {
    const res = await apiRequest('/account/profile', {
      method: 'PUT',
      body: JSON.stringify({ name, email }),
    });

    if (res.data && res.data.token) {
      tokenStorage.set(res.data.token);
    }
    return res.data;
  },

  async uploadAvatar(file) {
    const formData = new FormData();
    formData.append('avatar', file);

    const res = await apiRequest('/account/avatar', {
      method: 'POST',
      body: formData,
    });
    return res.data;
  },

  async removeAvatar() {
    const res = await apiRequest('/account/avatar', {
      method: 'DELETE',
    });
    return res.data;
  },

  async changePassword(currentPassword, newPassword, confirmPassword) {
    const res = await apiRequest('/account/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
    });

    if (res.data && res.data.token) {
      tokenStorage.set(res.data.token);
    }
    return res.data;
  },
};
