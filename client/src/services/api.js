// ==============================================================================
// Centralized API Client
// Handles authentication headers, token storage, and standardized error parsing
// ==============================================================================

const TOKEN_KEY = 'final_qms_auth_token';

export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  remove: () => localStorage.removeItem(TOKEN_KEY),
};

export async function apiRequest(endpoint, options = {}) {
  const token = tokenStorage.get();

  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  // If body is FormData (e.g. avatar file upload), remove Content-Type header so browser sets boundary
  if (options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  const config = {
    ...options,
    headers,
    credentials: 'include',
  };

  try {
    const apiBase = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || '/api';
    const response = await fetch(`${apiBase}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`, config);

    let data;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      data = { message: await response.text() };
    }

    if (!response.ok) {
      const error = new Error(
        data.error || data.message || `Request failed with status ${response.status}`
      );
      error.status = response.status;
      error.code = data.code || 'API_ERROR';
      error.errors = data.errors || [];
      error.data = data;

      // Handle unauthenticated state ONLY for genuine Final QMS user session failure.
      // Downstream integration errors (e.g. MediScan or RedCarpet) must never log the user out.
      const isDownstreamIntegrationError =
        data.service === 'mediscan' ||
        data.service === 'redcarpet' ||
        data.code?.startsWith('MEDISCAN_') ||
        data.code?.startsWith('REDCARPET_') ||
        data.upstreamStatus !== undefined;

      const isQmsSessionAuthError =
        response.status === 401 &&
        endpoint !== '/auth/login' &&
        !isDownstreamIntegrationError &&
        (data.code === 'UNAUTHENTICATED' ||
          data.code === 'TOKEN_EXPIRED' ||
          data.code === 'INVALID_TOKEN' ||
          data.code === 'USER_NOT_FOUND' ||
          !data.code);

      if (isQmsSessionAuthError) {
        tokenStorage.remove();
        window.dispatchEvent(new CustomEvent('final_qms:unauthorized'));
      }

      throw error;
    }

    return data;
  } catch (err) {
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      const networkError = new Error(
        'Unable to reach backend server. Please verify the Express backend is running on port 5000.'
      );
      networkError.code = 'NETWORK_ERROR';
      throw networkError;
    }
    throw err;
  }
}
