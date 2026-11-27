// ==============================================================================
// Centralized Query Key Factory — Final QMS
// Structured, hierarchical cache keys for precise query targeting & invalidation
// ==============================================================================

export const queryKeys = {
  // Dashboard & System Metrics
  dashboard: {
    all: ['dashboard'],
    summary: () => [...queryKeys.dashboard.all, 'summary'],
  },

  // MediScan Healthcare Organizations
  mediscan: {
    all: ['mediscan'],
    organizations: (filters) => [...queryKeys.mediscan.all, 'organizations', filters || {}],
    organization: (name) => [...queryKeys.mediscan.all, 'organization', name],
    subscription: (name) => [...queryKeys.mediscan.all, 'subscription', name],
    status: () => [...queryKeys.mediscan.all, 'status'],
  },

  // RedCarpet Enterprise Organizations
  redcarpet: {
    all: ['redcarpet'],
    organizations: (filters) => [...queryKeys.redcarpet.all, 'organizations', filters || {}],
    organization: (id) => [...queryKeys.redcarpet.all, 'organization', id],
    status: () => [...queryKeys.redcarpet.all, 'status'],
  },

  // OrderEasy Franchise & Restaurant Organizations
  ordereasy: {
    all: ['ordereasy'],
    organizations: (filters) => [...queryKeys.ordereasy.all, 'organizations', filters || {}],
    organization: (id) => [...queryKeys.ordereasy.all, 'organization', id],
    status: () => [...queryKeys.ordereasy.all, 'status'],
    plans: (status) => [...queryKeys.ordereasy.all, 'plans', status || 'ALL'],
    activePlans: () => [...queryKeys.ordereasy.all, 'plans', 'active'],
  },

  // Subscription Plans Catalog
  subscriptions: {
    all: ['subscriptions'],
    plans: (status) => [...queryKeys.subscriptions.all, 'plans', status || 'ALL'],
    activePlans: () => [...queryKeys.subscriptions.all, 'plans', 'active'],
    plan: (id) => [...queryKeys.subscriptions.all, 'plan', id],
  },
};

