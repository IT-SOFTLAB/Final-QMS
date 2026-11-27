// ==============================================================================
// Dashboard Service
// ==============================================================================

import { apiRequest } from './api';

export const dashboardService = {
  async getSummary() {
    const response = await apiRequest('/dashboard/summary');
    return response.data;
  },
};
