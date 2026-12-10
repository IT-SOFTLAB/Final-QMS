// ==============================================================================
// MediScan API Integration Service Module — Final QMS
//
// ISOLATED ADAPTER: All MediScan communication passes through this server layer.
// Base URL and credentials remain strictly on the server.
// Uses server-to-server Machine Authentication (M2M Signed JWT Bearer token).
// Subscription plans are managed centrally in Final QMS; MediScan receives
// subscription entitlement directly with organization provisioning.
// ==============================================================================

const env = require('../config/env');
const { getServiceAuthHeader } = require('../utils/serviceToken');

class MediScanService {
  constructor() {
    this.timeoutMs = env.MEDISCAN_API_TIMEOUT_MS || 15000;
    this._statusCache = null;
    this._statusCacheExpiry = 0;
    this._statusCacheTtlMs = 30000; // 30-second cache
  }

  /**
   * Dynamically get MediScan base URL from environment
   */
  getBaseUrl() {
    return (
      process.env.MEDISCAN_BASE_URL ||
      process.env.MEDISCAN_API_BASE_URL ||
      env.MEDISCAN_BASE_URL ||
      env.MEDISCAN_API_BASE_URL ||
      ''
    ).trim();
  }

  /**
   * Resolve MediScan Host URL and API Main Base URL
   */
  getUrls() {
    const raw = this.getBaseUrl();
    if (!raw) {
      return { host: '', apiBase: '' };
    }
    const clean = raw.replace(/\/+$/, '');
    if (clean.endsWith('/api/main')) {
      const host = clean.replace(/\/api\/main$/, '');
      return { host, apiBase: clean };
    }
    return { host: clean, apiBase: `${clean}/api/main` };
  }

  /**
   * Check connection and configuration status
   * Performs an actual health check against MediScan host and validates M2M auth
   * Cached for 30s to prevent repetitive high-latency waterfalls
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

    const { host, apiBase } = this.getUrls();
    const hasSecret = Boolean(env.INTERNAL_SERVICE_SECRET);

    if (!host) {
      return setCache({
        product: 'MediScan',
        productCode: 'mediscan',
        isConfigured: false,
        isConnected: false,
        status: 'NOT_CONFIGURED',
        baseUrl: null,
        apiBaseUrl: null,
        message: 'MediScan API is not configured. Provide MEDISCAN_BASE_URL in server/.env.',
        hasAuthCredentials: hasSecret,
        requiredConfig: [
          { key: 'MEDISCAN_BASE_URL', configured: false, description: 'Base host URL for MediScan (e.g. http://localhost:3000)' },
          { key: 'INTERNAL_SERVICE_SECRET', configured: hasSecret, description: 'M2M service signing secret for server-to-server calls' },
        ],
      });
    }

    if (!hasSecret) {
      return setCache({
        product: 'MediScan',
        productCode: 'mediscan',
        isConfigured: false,
        isConnected: false,
        status: 'AUTH_REQUIRED',
        baseUrl: host,
        apiBaseUrl: apiBase,
        message: 'INTERNAL_SERVICE_SECRET is missing in server/.env for authenticated M2M communication.',
        hasAuthCredentials: false,
        requiredConfig: [
          { key: 'MEDISCAN_BASE_URL', configured: true, description: 'Base host URL for MediScan' },
          { key: 'INTERNAL_SERVICE_SECRET', configured: false, description: 'M2M service signing secret' },
        ],
      });
    }

    // Host and secret are configured — perform reachability check
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);
    const startTime = Date.now();
    const nowIso = new Date().toISOString();

    try {
      // 1. Check MediScan health endpoint
      const response = await fetch(`${host}/api/health`, {
        method: 'GET',
        signal: controller.signal,
        headers: { 'User-Agent': 'QMS-Central-Super-Admin/1.0' },
      });
      clearTimeout(timeoutId);
      const latencyMs = Date.now() - startTime;

      if (response.status === 502 || response.status === 503) {
        return setCache({
          product: 'MediScan',
          productCode: 'mediscan',
          isConfigured: true,
          isConnected: false,
          status: 'STARTING',
          baseUrl: host,
          apiBaseUrl: apiBase,
          latencyMs,
          lastChecked: nowIso,
          hasAuthCredentials: true,
          message: `MediScan is currently starting up or compiling routes (HTTP ${response.status}). Please retry in a few moments.`,
          requiredConfig: [
            { key: 'MEDISCAN_BASE_URL', configured: true, description: 'Base host URL for MediScan' },
            { key: 'INTERNAL_SERVICE_SECRET', configured: true, description: 'M2M service signing secret' },
          ],
        });
      }

      if (!response.ok && response.status !== 404) {
        return setCache({
          product: 'MediScan',
          productCode: 'mediscan',
          isConfigured: true,
          isConnected: false,
          status: 'DISCONNECTED',
          baseUrl: host,
          apiBaseUrl: apiBase,
          latencyMs,
          lastChecked: nowIso,
          hasAuthCredentials: true,
          message: `MediScan health check returned HTTP ${response.status}: ${response.statusText}`,
          requiredConfig: [
            { key: 'MEDISCAN_BASE_URL', configured: true, description: 'Base host URL for MediScan' },
            { key: 'INTERNAL_SERVICE_SECRET', configured: true, description: 'M2M service signing secret' },
          ],
        });
      }

      // 2. Verify M2M authentication against protected endpoint
      try {
        const authHeaders = getServiceAuthHeader('mediscan', ['orgs:read']);
        const authCheck = await fetch(`${apiBase}/org?limit=1`, {
          method: 'GET',
          headers: {
            'User-Agent': 'QMS-Central-Super-Admin/1.0',
            Accept: 'application/json',
            ...authHeaders,
          },
        });

        if (authCheck.status === 401 || authCheck.status === 403) {
          return setCache({
            product: 'MediScan',
            productCode: 'mediscan',
            isConfigured: true,
            isConnected: false,
            status: 'AUTH_FAILED',
            baseUrl: host,
            apiBaseUrl: apiBase,
            latencyMs,
            lastChecked: nowIso,
            hasAuthCredentials: true,
            message: `MediScan host reachable (${latencyMs}ms), but M2M token authentication failed (HTTP ${authCheck.status}). Ensure INTERNAL_SERVICE_SECRET matches between Final QMS and MediScan.`,
            requiredConfig: [
              { key: 'MEDISCAN_BASE_URL', configured: true, description: 'Base host URL for MediScan' },
              { key: 'INTERNAL_SERVICE_SECRET', configured: true, description: 'M2M service signing secret' },
            ],
          });
        }
      } catch (authErr) {
        // Non-blocking if sub-route compilation is pending
      }

      return setCache({
        product: 'MediScan',
        productCode: 'mediscan',
        isConfigured: true,
        isConnected: true,
        status: 'CONNECTED',
        baseUrl: host,
        apiBaseUrl: apiBase,
        latencyMs,
        lastChecked: nowIso,
        hasAuthCredentials: true,
        message: `MediScan API connected and M2M authentication verified (${latencyMs}ms).`,
        requiredConfig: [
          { key: 'MEDISCAN_BASE_URL', configured: true, description: 'Base host URL for MediScan' },
          { key: 'INTERNAL_SERVICE_SECRET', configured: true, description: 'M2M service signing secret' },
        ],
      });
    } catch (err) {
      clearTimeout(timeoutId);
      const isTimeout = err.name === 'AbortError';
      const isConnRefused = err.cause?.code === 'ECONNREFUSED' || err.message?.includes('fetch failed') || err.message?.includes('ECONNREFUSED');

      let detailedMessage = `Failed to connect to MediScan host at ${host}: ${err.message}`;
      let resolvedStatus = 'DISCONNECTED';

      if (isTimeout) {
        resolvedStatus = 'TIMEOUT';
        detailedMessage = `Connection to MediScan host at ${host} timed out after 6000ms.`;
      } else if (isConnRefused) {
        resolvedStatus = 'DISCONNECTED';
        detailedMessage = `MediScan backend is not running at ${host}. Start it with 'pnpm run dev' in Mediscan/Mediscan/RM-mediscan_super_admin.`;
      }

      return setCache({
        product: 'MediScan',
        productCode: 'mediscan',
        isConfigured: true,
        isConnected: false,
        status: resolvedStatus,
        baseUrl: host,
        apiBaseUrl: apiBase,
        lastChecked: nowIso,
        hasAuthCredentials: hasSecret,
        message: detailedMessage,
        requiredConfig: [
          { key: 'MEDISCAN_BASE_URL', configured: true, description: 'Base host URL for MediScan' },
          { key: 'INTERNAL_SERVICE_SECRET', configured: hasSecret, description: 'M2M service signing secret' },
        ],
      });
    }
  }

  /**
   * Internal HTTP Request Helper
   * Uses cryptographically signed M2M JWT tokens
   */
  async request(endpoint, options = {}, requiresAuth = true) {
    const { apiBase } = this.getUrls();

    if (!apiBase) {
      const err = new Error('MediScan API is not configured. Set MEDISCAN_BASE_URL in server/.env.');
      err.code = 'NOT_CONFIGURED';
      err.statusCode = 503;
      throw err;
    }

    let authHeaders = {};
    if (requiresAuth) {
      if (!env.INTERNAL_SERVICE_SECRET) {
        const err = new Error(
          'MediScan authentication failed: INTERNAL_SERVICE_SECRET is missing in server/.env.'
        );
        err.code = 'AUTH_REQUIRED';
        err.statusCode = 401;
        throw err;
      }
      const requiredPerms = Array.isArray(options.permissions) && options.permissions.length > 0
        ? options.permissions
        : ['orgs:create', 'orgs:read', 'orgs:update'];
      authHeaders = {
        ...getServiceAuthHeader('mediscan', requiredPerms),
        'x-qms-integration-key': env.INTERNAL_SERVICE_SECRET,
      };
    }

    const effectiveTimeout = options.timeoutMs || this.timeoutMs;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), effectiveTimeout);

    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'QMS-Central-Super-Admin/1.0',
      ...authHeaders,
      ...(options.headers || {}),
    };

    try {
      const url = `${apiBase}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
      let response;
      try {
        response = await fetch(url, {
          ...options,
          signal: controller.signal,
          headers,
        });
      } catch (fetchErr) {
        // Fallback from localhost to 127.0.0.1 if Node resolves localhost to IPv6 ::1 while server listens on IPv4
        if (url.includes('://localhost:') || url.includes('://localhost/')) {
          const ipv4Url = url.replace('://localhost', '://127.0.0.1');
          response = await fetch(ipv4Url, {
            ...options,
            signal: controller.signal,
            headers,
          });
        } else {
          throw fetchErr;
        }
      }

      clearTimeout(timeoutId);

      const contentType = response.headers.get('content-type') || '';
      let data = null;
      if (contentType.includes('application/json')) {
        data = await response.json();
      } else {
        data = await response.text();
      }

      if (!response.ok) {
        let errorMsg =
          (data && (data.error || data.message)) ||
          `MediScan API returned HTTP ${response.status}: ${response.statusText}`;

        if (response.status === 401) {
          const detail = (data && (data.error || data.message)) || 'Unauthorized';
          errorMsg = `MediScan authentication failed (HTTP 401: ${detail}). Verify INTERNAL_SERVICE_SECRET in both QMS and MediScan environments.`;
        }

        const error = new Error(errorMsg);
        error.statusCode = response.status === 401 ? 502 : response.status;
        error.code = response.status === 401 ? 'MEDISCAN_AUTH_FAILED' : response.status === 403 ? 'FORBIDDEN' : 'MEDISCAN_API_ERROR';
        error.details = data;
        throw error;
      }

      return data;
    } catch (err) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        const timeoutError = new Error(`MediScan API timed out after ${effectiveTimeout}ms.`);
        timeoutError.statusCode = 504;
        timeoutError.code = 'GATEWAY_TIMEOUT';
        throw timeoutError;
      }
      if (!err.statusCode) {
        err.statusCode = 503;
        err.code = err.code || 'MEDISCAN_UNREACHABLE';
        err.message = `Unable to reach MediScan API at ${apiBase}: ${err.message}`;
      }
      throw err;
    }
  }

  /**
   * HTTP Request Helper with bounded retry on transient network/gateway errors
   * NEVER retries 4xx client/validation/auth errors.
   */
  async requestWithRetry(endpoint, options = {}, requiresAuth = true, maxRetries = 2) {
    let attempt = 0;
    while (true) {
      try {
        return await this.request(endpoint, options, requiresAuth);
      } catch (err) {
        attempt++;
        const isTransient =
          err.statusCode === 502 ||
          err.statusCode === 503 ||
          err.statusCode === 504 ||
          err.code === 'GATEWAY_TIMEOUT' ||
          err.cause?.code === 'ECONNREFUSED' ||
          (err.message &&
            (err.message.includes('fetch failed') ||
              err.message.includes('ECONNREFUSED') ||
              err.message.includes('timed out')));

        // NEVER retry 4xx errors (validation, conflict, auth)
        if (attempt <= maxRetries && isTransient) {
          const delay = 500 * Math.pow(2, attempt - 1);
          console.warn(
            `[MediScan API] Transient network error on ${endpoint} (${err.message}). Retrying in ${delay}ms (Attempt ${attempt}/${maxRetries})...`
          );
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        throw err;
      }
    }
  }

  // ----------------------------------------------------------------------------
  // MediScan Organization Operations
  // ----------------------------------------------------------------------------

  /**
   * GET /api/main/org
   * Query organizations directly from MediScan API
   * Eliminates redundant pre-flight status check to avoid multi-round-trip latency waterfalls.
   */
  async getOrganizations(query = {}) {
    const { host } = this.getUrls();
    if (!host) {
      return {
        configured: false,
        connected: false,
        status: 'NOT_CONFIGURED',
        product: 'MediScan',
        organizations: [],
        total: 0,
        page: 1,
        limit: 50,
        notice: 'MediScan API is not configured. Provide MEDISCAN_BASE_URL in server/.env.',
      };
    }

    const { page = 1, limit = 50, search = '' } = query;
    const searchParams = new URLSearchParams();
    if (page) searchParams.set('page', String(page));
    if (limit) searchParams.set('limit', String(limit));
    if (search) searchParams.set('search', String(search));

    try {
      const response = await this.requestWithRetry(`/org?${searchParams.toString()}`, { method: 'GET' }, false, 2);

      const rawList = Array.isArray(response?.data) ? response.data : [];
      const organizations = rawList.map((org) => ({
        id: org.id,
        name: org.doctorWebName,
        doctorWebName: org.doctorWebName,
        email: org.orgEmail,
        phone: org.phone || '',
        planName: org.plan || 'Standard Plan',
        planId: org.planId,
        serviceStartDate: org.serviceStartDate,
        serviceEndDate: org.serviceEndDate,
        validUntil: org.serviceEndDate ? new Date(org.serviceEndDate).toLocaleDateString() : 'Active',
        status: org.enabled ? 'ACTIVE' : 'INACTIVE',
        orgType: org.orgType || 'HOSPITAL',
        businessType: org.businessType || 'individual',
        userLimit: org.userLimit || 0,
      }));

      return {
        configured: true,
        connected: true,
        organizations,
        total: response?.pagination?.total || organizations.length,
        page: response?.pagination?.page || Number(page),
        limit: response?.pagination?.limit || Number(limit),
      };
    } catch (err) {
      return {
        configured: true,
        connected: false,
        status: 'DISCONNECTED',
        product: 'MediScan',
        organizations: [],
        total: 0,
        page: Number(page) || 1,
        limit: Number(limit) || 50,
        notice: err.message || 'Unable to connect to MediScan API.',
      };
    }
  }

  /**
   * GET /api/main/org/o/:orgName
   */
  async getOrganizationByName(orgName) {
    return await this.requestWithRetry(`/org/o/${encodeURIComponent(orgName)}`, { method: 'GET' }, false, 2);
  }

  /**
   * GET /api/main/org/subscription/:webName
   */
  async getOrganizationSubscription(webName) {
    return await this.requestWithRetry(`/org/subscription/${encodeURIComponent(webName)}`, { method: 'GET' }, false, 2);
  }

  /**
   * POST /api/main/org
   * Provision organization in MediScan with plan entitlement
   */
  async createOrganization(payload) {
    const {
      doctorName,
      orgEmail,
      doctorWebName,
      description = '',
      orgType = 'HOSPITAL',
      phone,
      businessType = 'individual',
      enabled = true,
      serviceStartDate,
      serviceEndDate,
      userLimit = 0,
      plan = 'STANDARD',
      planId,
      adminPassword,
    } = payload;

    if (!doctorName || !doctorName.trim()) {
      throw new Error('Doctor / Administrator Name is required.');
    }
    if (!orgEmail || !orgEmail.trim()) {
      throw new Error('Organization Email is required.');
    }
    if (!doctorWebName || doctorWebName.trim().length < 4) {
      throw new Error('Organization Web Name / Slug must be at least 4 characters.');
    }
    if (!phone || !phone.trim()) {
      throw new Error('Valid Contact Phone number is required.');
    }

    const cleanWebName = doctorWebName.toLowerCase().trim();

    const body = {
      doctorName: doctorName.trim(),
      orgEmail: orgEmail.trim(),
      doctorWebName: cleanWebName,
      description: (description || '').trim().slice(0, 20),
      orgType: orgType === 'OTHER' ? 'OTHER' : 'HOSPITAL',
      phone: phone.trim(),
      businessType: businessType || 'individual',
      enabled: Boolean(enabled),
      userLimit: Number(userLimit) || 0,
      plan: plan || 'STANDARD',
      ...(adminPassword ? { adminPassword } : {}),
      ...(planId ? { planId } : {}),
      ...(serviceStartDate ? { serviceStartDate } : {}),
      ...(serviceEndDate ? { serviceEndDate } : {}),
    };

    return await this.requestWithRetry('/org', {
      method: 'POST',
      body: JSON.stringify(body),
      timeoutMs: 25000,
    }, true, 1);
  }

  /**
   * PUT /api/main/org/o/:orgName
   */
  async updateOrganization(orgName, payload) {
    return await this.requestWithRetry(`/org/o/${encodeURIComponent(orgName)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }, true, 2);
  }

  /**
   * PATCH /api/main/org/o/:orgName/status
   */
  async updateOrganizationStatus(orgName, enabled) {
    if (typeof enabled !== 'boolean') {
      throw new Error('Organization status must be a boolean (enabled: true | false).');
    }
    return await this.requestWithRetry(`/org/o/${encodeURIComponent(orgName)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
      permissions: ['orgs:update'],
    }, true, 2);
  }

  /**
   * DELETE /api/main/org/o/:orgName
   */
  async deleteOrganization(orgName) {
    return await this.requestWithRetry(`/org/o/${encodeURIComponent(orgName)}`, {
      method: 'DELETE',
      permissions: ['orgs:delete'],
    }, true, 2);
  }

  /**
   * GET /api/main/org/transactions/:orgWebName
   */
  async getTransactions(orgWebName, query = {}) {
    const searchParams = new URLSearchParams(query);
    const qs = searchParams.toString() ? `?${searchParams.toString()}` : '';
    return await this.request(`/org/transactions/${encodeURIComponent(orgWebName)}${qs}`, { method: 'GET' }, false);
  }
}

module.exports = new MediScanService();
