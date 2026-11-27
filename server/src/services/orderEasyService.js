// ==============================================================================
// OrderEasy API Integration Service Module — Final QMS
//
// ISOLATED ADAPTER: All OrderEasy communication passes through this server layer.
// Base URL and credentials remain strictly on the server.
// Uses secure backend-to-backend authentication via x-superadmin-secret header.
// Subscription plans are managed centrally in Final QMS; OrderEasy receives
// mapped plan entitlement and updates.
// ==============================================================================

const env = require('../config/env');

class OrderEasyService {
  constructor() {
    this.timeoutMs = env.ORDEREASY_API_TIMEOUT_MS || 15000;
    this._statusCache = null;
    this._statusCacheExpiry = 0;
    this._statusCacheTtlMs = 30000; // 30-second status cache
  }

  /**
   * Dynamically get OrderEasy Base URL from environment
   */
  getBaseUrl() {
    const raw = (
      process.env.ORDEREASY_BASE_URL ||
      process.env.ORDEREASY_API_BASE_URL ||
      env.ORDEREASY_BASE_URL ||
      env.ORDEREASY_API_BASE_URL ||
      'http://localhost:3001'
    ).trim();
    return raw.replace(/\/+$/, '');
  }

  /**
   * Dynamically get OrderEasy Super Admin Secret from environment
   */
  getSecret() {
    return (
      process.env.ORDEREASY_SUPERADMIN_SECRET ||
      env.ORDEREASY_SUPERADMIN_SECRET ||
      process.env.HASH_SECRET ||
      process.env.AUTH_SECRET ||
      'jhgytreswaqGVFCDXERTFVGYV3456Y7U8I9WAEZSXRDVBNHJ'
    ).trim();
  }

  /**
   * Generates authorization headers for backend-to-backend calls
   */
  getAuthHeaders() {
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'x-superadmin-secret': this.getSecret(),
    };
  }

  /**
   * Internal HTTP Request Helper with timeout and detailed error diagnostics
   */
  async _request(endpoint, options = {}) {
    const baseUrl = this.getBaseUrl();
    if (!baseUrl) {
      const err = new Error('OrderEasy API Base URL is not configured. Set ORDEREASY_BASE_URL in server/.env.');
      err.code = 'ORDEREASY_NOT_CONFIGURED';
      err.statusCode = 503;
      throw err;
    }

    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const url = `${baseUrl}${cleanEndpoint}`;

    const headers = {
      ...this.getAuthHeaders(),
      ...(options.headers || {}),
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const contentType = response.headers.get('content-type') || '';
      let data = null;
      if (contentType.includes('application/json')) {
        data = await response.json();
      } else {
        const text = await response.text();
        try {
          data = JSON.parse(text);
        } catch {
          data = { message: text };
        }
      }

      if (!response.ok) {
        let errorMsg =
          data?.error ||
          data?.message ||
          `OrderEasy API returned HTTP ${response.status}: ${response.statusText}`;

        if (response.status === 401) {
          errorMsg = `OrderEasy authentication failed (HTTP 401). Verify ORDEREASY_SUPERADMIN_SECRET matches OrderEasy HASH_SECRET/AUTH_SECRET.`;
        }

        const err = new Error(errorMsg);
        err.statusCode = response.status;
        err.code = data?.code || (response.status === 401 ? 'AUTHENTICATION_FAILED' : 'ORDEREASY_API_ERROR');
        err.details = data;
        throw err;
      }

      return data;
    } catch (err) {
      clearTimeout(timeoutId);

      if (err.name === 'AbortError') {
        const timeoutErr = new Error(`OrderEasy API request timed out after ${this.timeoutMs}ms (${endpoint})`);
        timeoutErr.statusCode = 504;
        timeoutErr.code = 'ORDEREASY_TIMEOUT';
        throw timeoutErr;
      }

      const isConnRefused =
        err.cause?.code === 'ECONNREFUSED' ||
        err.message?.includes('fetch failed') ||
        err.message?.includes('ECONNREFUSED');

      if (isConnRefused) {
        const connErr = new Error(
          `Unable to connect to OrderEasy at ${baseUrl}. Ensure OrderEasy backend is running.`
        );
        connErr.statusCode = 503;
        connErr.code = 'ORDEREASY_UNREACHABLE';
        connErr.details = { host: baseUrl, endpoint };
        throw connErr;
      }

      throw err;
    }
  }

  /**
   * Check connection and configuration status
   * Cached for 30s to prevent high-latency waterfalls
   */
  async getStatus(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && this._statusCache && this._statusCacheExpiry > now) {
      return this._statusCache;
    }

    const setCache = (res) => {
      this._statusCache = res;
      this._statusCacheExpiry = Date.now() + this._statusCacheTtlMs;
      return res;
    };

    const baseUrl = this.getBaseUrl();
    const secret = this.getSecret();
    const hasSecret = Boolean(secret);

    if (!baseUrl) {
      return setCache({
        product: 'OrderEasy',
        productCode: 'ordereasy',
        isConfigured: false,
        isConnected: false,
        status: 'NOT_CONFIGURED',
        baseUrl: null,
        message: 'OrderEasy API is not configured. Provide ORDEREASY_BASE_URL in server/.env.',
        hasAuthCredentials: hasSecret,
      });
    }

    const startTime = Date.now();
    try {
      // Diagnostic ping using businesses endpoint with timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const response = await fetch(`${baseUrl}/api/main/superadmin/businesses`, {
        method: 'GET',
        headers: this.getAuthHeaders(),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const latencyMs = Date.now() - startTime;

      if (response.ok) {
        return setCache({
          product: 'OrderEasy',
          productCode: 'ordereasy',
          isConfigured: true,
          isConnected: true,
          status: 'CONNECTED',
          baseUrl,
          latencyMs,
          message: `Connected successfully (${latencyMs}ms).`,
          hasAuthCredentials: true,
        });
      }

      if (response.status === 401) {
        return setCache({
          product: 'OrderEasy',
          productCode: 'ordereasy',
          isConfigured: true,
          isConnected: false,
          status: 'AUTH_FAILED',
          baseUrl,
          latencyMs,
          message: 'OrderEasy host is reachable, but x-superadmin-secret authentication failed (HTTP 401).',
          hasAuthCredentials: hasSecret,
        });
      }

      return setCache({
        product: 'OrderEasy',
        productCode: 'ordereasy',
        isConfigured: true,
        isConnected: false,
        status: 'UNAVAILABLE',
        baseUrl,
        latencyMs,
        message: `OrderEasy returned HTTP ${response.status}: ${response.statusText}`,
        hasAuthCredentials: hasSecret,
      });
    } catch (err) {
      const isConnRefused =
        err.cause?.code === 'ECONNREFUSED' ||
        err.message?.includes('fetch failed') ||
        err.message?.includes('ECONNREFUSED') ||
        err.name === 'AbortError';

      return setCache({
        product: 'OrderEasy',
        productCode: 'ordereasy',
        isConfigured: Boolean(baseUrl),
        isConnected: false,
        status: 'DISCONNECTED',
        baseUrl,
        message: isConnRefused
          ? `OrderEasy backend is currently offline or unreachable at ${baseUrl}.`
          : err.message,
        hasAuthCredentials: hasSecret,
      });
    }
  }

  /**
   * 1. Onboard a new business in OrderEasy
   * POST /api/main/superadmin/onboard
   */
  async onboardBusiness(payload) {
    return await this._request('/api/main/superadmin/onboard', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  /**
   * 2. Reset shop admin credentials or unlock account
   * POST /api/main/superadmin/reset-credentials
   */
  async resetCredentials(payload) {
    return await this._request('/api/main/superadmin/reset-credentials', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  /**
   * 2.5. Unlock locked shop admin account
   * POST /api/main/superadmin/unlock-account
   */
  async unlockAccount(identifier) {
    return await this._request('/api/main/superadmin/unlock-account', {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    });
  }

  /**
   * 3. Renew or switch franchise subscription plan
   * POST /api/main/superadmin/renew-plan
   */
  async renewPlan(payload) {
    return await this._request('/api/main/superadmin/renew-plan', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  /**
   * 4. List all onboarded businesses with subscription health
   * GET /api/main/superadmin/businesses
   */
  async getBusinesses() {
    return await this._request('/api/main/superadmin/businesses', {
      method: 'GET',
    });
  }

  /**
   * 5. Get available subscription plans from OrderEasy
   * GET /api/main/superadmin/plans
   */
  async getPlans() {
    return await this._request('/api/main/superadmin/plans', {
      method: 'GET',
    });
  }

  /**
   * 6. Create plan in OrderEasy
   * POST /api/main/superadmin/plans
   */
  async createPlan(planData) {
    return await this._request('/api/main/superadmin/plans', {
      method: 'POST',
      body: JSON.stringify(planData),
    });
  }

  /**
   * 7. Update plan in OrderEasy
   * PUT /api/main/superadmin/plans/:id
   */
  async updatePlan(planId, planData) {
    return await this._request(`/api/main/superadmin/plans/${planId}`, {
      method: 'PUT',
      body: JSON.stringify(planData),
    });
  }

  /**
   * 8. Delete plan in OrderEasy
   * DELETE /api/main/superadmin/plans/:id
   */
  async deletePlan(planId) {
    return await this._request(`/api/main/superadmin/plans/${planId}`, {
      method: 'DELETE',
    });
  }
}

module.exports = new OrderEasyService();

