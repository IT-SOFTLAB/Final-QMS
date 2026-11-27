// ==============================================================================
// RedCarpet API Integration Service Module — Final QMS
//
// ISOLATED ADAPTER: All RedCarpet communication passes through this server layer.
// Base URL and credentials are kept strictly on the server.
// Uses server-to-server Machine Authentication (M2M Signed JWT Bearer token).
// Subscription plans are managed centrally in Final QMS; RedCarpet receives
// subscription entitlement directly with business onboarding.
// ==============================================================================

const env = require('../config/env');
const { getServiceAuthHeader } = require('../utils/serviceToken');
const { calculateSubscriptionEndDate } = require('../utils/subscriptionCalculator');

class RedCarpetService {
  constructor() {
    this.timeoutMs = env.REDCARPET_API_TIMEOUT_MS || 15000;
    this._statusCache = null;
    this._statusCacheExpiry = 0;
    this._statusCacheTtlMs = 30000; // 30-second cache
  }

  /**
   * Dynamically get RedCarpet Base URL from environment
   */
  getBaseUrl() {
    const raw = (
      process.env.REDCARPET_BASE_URL ||
      process.env.REDCARPET_API_BASE_URL ||
      env.REDCARPET_BASE_URL ||
      env.REDCARPET_API_BASE_URL ||
      ''
    ).trim();
    return raw.replace(/\/+$/, '');
  }

  /**
   * Dynamically get RedCarpet API Key or Secret from environment (optional)
   */
  getApiKey() {
    return (
      process.env.REDCARPET_API_KEY ||
      env.REDCARPET_API_KEY ||
      env.INTERNAL_SERVICE_SECRET ||
      ''
    ).trim();
  }

  /**
   * Map QMS Subscription Plan to RedCarpet Plan Metadata
   * All plans grant full features and unlimited store capacity.
   *
   * @param {Object} qmsPlan - PostgreSQL SubscriptionPlan record
   * @param {Date|string} [startDate=new Date()] - Start date for calculating expiresAt
   */
  mapQmsPlanToRedCarpet(qmsPlan, startDate = new Date()) {
    if (!qmsPlan) {
      throw new Error('A valid subscription plan is required for RedCarpet onboarding.');
    }

    if (qmsPlan.status !== 'Active') {
      throw new Error(`The selected subscription plan '${qmsPlan.name}' is inactive and cannot be assigned.`);
    }

    const start = new Date(startDate || Date.now());
    const expiresAtDate = calculateSubscriptionEndDate(
      start,
      qmsPlan.validityDuration,
      qmsPlan.billingPeriodUnit
    );

    const priceNum = Number(qmsPlan.price) || 0;
    const tier = priceNum >= 8000 ? 'enterprise' : priceNum >= 2500 ? 'growth' : 'starter';

    return {
      name: qmsPlan.name,
      tier,
      maxStores: 9999, // Unlimited stores per requirements
      status: 'active',
      expiresAt: expiresAtDate.toISOString(),
    };
  }

  /**
   * Live Integration Diagnostics & Status Check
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

    const baseUrl = this.getBaseUrl();
    const apiKey = this.getApiKey();
    const hasSecret = Boolean(env.INTERNAL_SERVICE_SECRET || apiKey);

    if (!baseUrl) {
      return setCache({
        product: 'RedCarpet',
        productCode: 'redcarpet',
        isConfigured: false,
        isConnected: false,
        status: 'NOT_CONFIGURED',
        baseUrl: null,
        hasAuthCredentials: hasSecret,
        message: 'RedCarpet API is not configured. Provide REDCARPET_BASE_URL in server/.env.',
        requiredConfig: [
          {
            key: 'REDCARPET_BASE_URL',
            configured: false,
            description: 'Base host URL for RedCarpet backend (e.g. http://localhost:5000)',
          },
          {
            key: 'INTERNAL_SERVICE_SECRET',
            configured: hasSecret,
            description: 'M2M service signing secret for server-to-server calls',
          },
        ],
      });
    }

    // Attempt real live health probe
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);
    const startTime = Date.now();
    const nowIso = new Date().toISOString();

    try {
      let response;
      try {
        response = await fetch(`${baseUrl}/health`, {
          method: 'GET',
          signal: controller.signal,
          headers: {
            'User-Agent': 'QMS-Central-Super-Admin/1.0',
            ...(apiKey ? { 'X-API-Key': apiKey } : {}),
          },
        });
      } catch (healthErr) {
        if (healthErr.name === 'AbortError') throw healthErr;
        response = await fetch(`${baseUrl}/api/health`, {
          method: 'GET',
          signal: controller.signal,
          headers: {
            'User-Agent': 'QMS-Central-Super-Admin/1.0',
            ...(apiKey ? { 'X-API-Key': apiKey } : {}),
          },
        });
      }

      clearTimeout(timeoutId);
      const latencyMs = Date.now() - startTime;

      if (response.status === 401 || response.status === 403) {
        return setCache({
          product: 'RedCarpet',
          productCode: 'redcarpet',
          isConfigured: true,
          isConnected: false,
          status: 'AUTH_FAILED',
          baseUrl,
          latencyMs,
          lastChecked: nowIso,
          hasAuthCredentials: hasSecret,
          message: `RedCarpet backend reachable (${latencyMs}ms), but authentication failed (HTTP ${response.status}). Verify INTERNAL_SERVICE_SECRET.`,
          requiredConfig: [
            { key: 'REDCARPET_BASE_URL', configured: true, description: 'Base host URL for RedCarpet' },
            { key: 'INTERNAL_SERVICE_SECRET', configured: hasSecret, description: 'M2M service signing secret' },
          ],
        });
      }

      if (response.status === 503 || response.status === 502) {
        return setCache({
          product: 'RedCarpet',
          productCode: 'redcarpet',
          isConfigured: true,
          isConnected: false,
          status: 'STARTING',
          baseUrl,
          latencyMs,
          lastChecked: nowIso,
          hasAuthCredentials: hasSecret,
          message: `RedCarpet service is starting up (HTTP ${response.status}). Please retry in a few moments.`,
          requiredConfig: [
            { key: 'REDCARPET_BASE_URL', configured: true, description: 'Base host URL for RedCarpet' },
            { key: 'INTERNAL_SERVICE_SECRET', configured: hasSecret, description: 'M2M service signing secret' },
          ],
        });
      }

      const isConnected = response.ok || response.status === 404; // Host is answering requests
      return setCache({
        product: 'RedCarpet',
        productCode: 'redcarpet',
        isConfigured: true,
        isConnected,
        status: isConnected ? 'CONNECTED' : 'DISCONNECTED',
        baseUrl,
        latencyMs,
        lastChecked: nowIso,
        hasAuthCredentials: hasSecret,
        message: isConnected
          ? `RedCarpet API connected successfully (${latencyMs}ms).`
          : `RedCarpet host returned HTTP ${response.status}: ${response.statusText}`,
        requiredConfig: [
          { key: 'REDCARPET_BASE_URL', configured: true, description: 'Base host URL for RedCarpet' },
          { key: 'INTERNAL_SERVICE_SECRET', configured: hasSecret, description: 'M2M service signing secret' },
        ],
      });
    } catch (err) {
      clearTimeout(timeoutId);
      const isTimeout = err.name === 'AbortError';
      const isConnRefused = err.cause?.code === 'ECONNREFUSED' || err.message?.includes('fetch failed') || err.message?.includes('ECONNREFUSED');

      let detailedMessage = `Failed to connect to RedCarpet backend at ${baseUrl}: ${err.message}`;
      let resolvedStatus = 'DISCONNECTED';

      if (isTimeout) {
        resolvedStatus = 'TIMEOUT';
        detailedMessage = `Connection to RedCarpet host at ${baseUrl} timed out after 6000ms.`;
      } else if (isConnRefused) {
        resolvedStatus = 'DISCONNECTED';
        detailedMessage = `RedCarpet backend is not running at ${baseUrl}. Start it with 'node server.js' in redcarpetBac directory (PORT=5001).`;
      }

      return setCache({
        product: 'RedCarpet',
        productCode: 'redcarpet',
        isConfigured: true,
        isConnected: false,
        status: resolvedStatus,
        baseUrl,
        lastChecked: nowIso,
        hasAuthCredentials: hasSecret,
        message: detailedMessage,
        requiredConfig: [
          { key: 'REDCARPET_BASE_URL', configured: true, description: 'Base host URL for RedCarpet' },
          { key: 'INTERNAL_SERVICE_SECRET', configured: hasSecret, description: 'M2M service signing secret' },
        ],
      });
    }
  }

  /**
   * Internal HTTP Request Helper
   */
  async request(endpoint, options = {}) {
    const baseUrl = this.getBaseUrl();
    const apiKey = this.getApiKey();

    if (!baseUrl) {
      const err = new Error('RedCarpet API is not configured. Provide REDCARPET_BASE_URL in server/.env.');
      err.code = 'NOT_CONFIGURED';
      err.statusCode = 503;
      throw err;
    }

    let authHeaders = {};
    if (env.INTERNAL_SERVICE_SECRET) {
      authHeaders = getServiceAuthHeader('redcarpet', ['business:onboard', 'business:read', 'business:update']);
    } else if (apiKey) {
      authHeaders = {
        'X-API-Key': apiKey,
        Authorization: `Bearer ${apiKey}`,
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
      const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
      const url = `${baseUrl}${cleanEndpoint}`;
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers,
      });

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
          (data && (data.message || data.error)) ||
          `RedCarpet API returned HTTP ${response.status}: ${response.statusText}`;

        if (response.status === 409) {
          errorMsg = (data && (data.message || data.error)) || 'A business with this email or title already exists in RedCarpet.';
        } else if (response.status === 401 || response.status === 403) {
          errorMsg = `RedCarpet authentication failed (HTTP ${response.status}). Check INTERNAL_SERVICE_SECRET.`;
        }

        const error = new Error(errorMsg);
        error.statusCode = response.status;
        error.code = response.status === 409 ? 'DUPLICATE_ENTITY' : response.status === 404 ? 'NOT_FOUND' : 'REDCARPET_API_ERROR';
        error.details = data;
        throw error;
      }

      return data;
    } catch (err) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        const timeoutError = new Error(`RedCarpet API timed out after ${effectiveTimeout}ms.`);
        timeoutError.statusCode = 504;
        timeoutError.code = 'GATEWAY_TIMEOUT';
        throw timeoutError;
      }
      throw err;
    }
  }

  /**
   * HTTP Request Helper with bounded retry on transient network/gateway errors
   * NEVER retries 4xx client/validation/auth errors.
   */
  async requestWithRetry(endpoint, options = {}, maxRetries = 2) {
    let attempt = 0;
    while (true) {
      try {
        return await this.request(endpoint, options);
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

        // NEVER retry 4xx errors
        if (attempt <= maxRetries && isTransient) {
          const delay = 500 * Math.pow(2, attempt - 1);
          console.warn(
            `[RedCarpet API] Transient network error on ${endpoint} (${err.message}). Retrying in ${delay}ms (Attempt ${attempt}/${maxRetries})...`
          );
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        throw err;
      }
    }
  }

  // ----------------------------------------------------------------------------
  // Business Onboarding & Management Operations
  // ----------------------------------------------------------------------------

  /**
   * Onboard a new business in RedCarpet
   * Endpoint: POST /api/business/onboard (with fallback to legacy POST /api/shops)
   */
  async onboardBusiness(payload) {
    const {
      title,
      businessName,
      email,
      password,
      city = '',
      address = '',
      contactPhone = '',
      phone = '',
      image = '',
      description = '',
      subscriptionStatus = 'active',
      plan,
    } = payload;

    const resolvedTitle = (title || businessName || '').trim();
    const resolvedEmail = (email || '').trim().toLowerCase();
    const resolvedPhone = (contactPhone || phone || '').trim();

    if (!resolvedTitle) {
      throw new Error('Business Name / Title is required.');
    }
    if (!resolvedEmail) {
      throw new Error('Business Primary Email is required.');
    }
    if (!password || password.length < 6) {
      throw new Error('Business Admin Password is required (minimum 6 characters).');
    }
    if (!plan || !plan.name) {
      throw new Error('A valid subscription plan must be selected.');
    }

    const requestBody = {
      title: resolvedTitle,
      email: resolvedEmail,
      password,
      city: (city || '').trim(),
      address: (address || '').trim(),
      contactPhone: resolvedPhone,
      image: (image || '').trim(),
      description: (description || '').trim(),
      subscriptionStatus: subscriptionStatus === 'trial' ? 'trial' : 'active',
      plan: {
        name: plan.name,
        tier: plan.tier || 'starter',
        maxStores: Number(plan.maxStores) || 9999,
        status: plan.status || 'active',
        expiresAt: plan.expiresAt,
      },
    };

    try {
      const response = await this.requestWithRetry('/api/business/onboard', {
        method: 'POST',
        body: JSON.stringify(requestBody),
        timeoutMs: 25000,
      }, 1);

      if (response && response.password) {
        delete response.password;
      }
      return response;
    } catch (primaryErr) {
      if (primaryErr.statusCode === 404) {
        const fallbackResponse = await this.requestWithRetry('/api/shops', {
          method: 'POST',
          body: JSON.stringify(requestBody),
          timeoutMs: 25000,
        }, 1);
        if (fallbackResponse && fallbackResponse.password) {
          delete fallbackResponse.password;
        }
        return fallbackResponse;
      }
      throw primaryErr;
    }
  }

  /**
   * GET /api/shops
   */
  /**
   * Fetch All RedCarpet Shops / Businesses directly
   * Avoids redundant pre-flight health check to minimize latency
   */
  async getShops(query = {}) {
    const baseUrl = this.getBaseUrl();
    if (!baseUrl) {
      return {
        configured: false,
        connected: false,
        status: 'NOT_CONFIGURED',
        product: 'RedCarpet',
        organizations: [],
        total: 0,
        notice: 'RedCarpet API is not configured. Provide REDCARPET_BASE_URL in server/.env.',
      };
    }

    const searchParams = new URLSearchParams();
    if (query.search) searchParams.set('search', query.search);
    if (query.page) searchParams.set('page', String(query.page));
    if (query.limit) searchParams.set('limit', String(query.limit));

    const qs = searchParams.toString() ? `?${searchParams.toString()}` : '';

    try {
      const response = await this.requestWithRetry(`/api/shops${qs}`, { method: 'GET' }, 2);

      const rawList = Array.isArray(response?.data)
        ? response.data
        : Array.isArray(response?.shops)
        ? response.shops
        : Array.isArray(response)
        ? response
        : [];

      const organizations = rawList.map((shop) => ({
        id: shop._id || shop.id,
        title: shop.title || shop.businessName || shop.name || 'Unnamed Business',
        businessName: shop.title || shop.businessName || shop.name || 'Unnamed Business',
        email: shop.email || '',
        contactPhone: shop.contactPhone || shop.phone || '',
        city: shop.city || '',
        address: shop.address || '',
        description: shop.description || '',
        subscriptionStatus: (shop.subscriptionStatus || shop.status || 'ACTIVE').toUpperCase(),
        status: (shop.subscriptionStatus || shop.status || 'ACTIVE').toUpperCase(),
        plan: shop.plan || null,
        planName: shop.plan?.name || 'Standard Plan',
        subscriptionTier: shop.plan?.tier ? shop.plan.tier.toUpperCase() : 'STARTER',
        maxStores: shop.plan?.maxStores || 9999,
        expiresAt: shop.plan?.expiresAt || null,
        validUntil: shop.plan?.expiresAt ? new Date(shop.plan.expiresAt).toLocaleDateString() : 'Active',
        role: shop.role || 'business',
        createdAt: shop.createdAt || null,
      }));

      return {
        configured: true,
        connected: true,
        organizations,
        total: response?.total || organizations.length,
        page: Number(query.page) || 1,
        limit: Number(query.limit) || organizations.length,
      };
    } catch (err) {
      return {
        configured: true,
        connected: false,
        status: 'DISCONNECTED',
        product: 'RedCarpet',
        organizations: [],
        total: 0,
        notice: err.message || 'Unable to connect to RedCarpet API.',
      };
    }
  }

  /**
   * GET /api/shops/:id
   */
  async getShopById(id) {
    const raw = await this.requestWithRetry(`/api/shops/${encodeURIComponent(id)}`, { method: 'GET' }, 2);
    const shop = raw?.data || raw?.shop || raw;

    if (!shop) {
      throw new Error('Business not found in RedCarpet.');
    }

    return {
      id: shop._id || shop.id,
      title: shop.title || shop.businessName || shop.name || '',
      businessName: shop.title || shop.businessName || shop.name || '',
      email: shop.email || '',
      contactPhone: shop.contactPhone || shop.phone || '',
      city: shop.city || '',
      address: shop.address || '',
      description: shop.description || '',
      subscriptionStatus: (shop.subscriptionStatus || shop.status || 'ACTIVE').toUpperCase(),
      status: (shop.subscriptionStatus || shop.status || 'ACTIVE').toUpperCase(),
      plan: shop.plan || null,
      planName: shop.plan?.name || 'Standard Plan',
      subscriptionTier: shop.plan?.tier ? shop.plan.tier.toUpperCase() : 'STARTER',
      maxStores: shop.plan?.maxStores || 9999,
      expiresAt: shop.plan?.expiresAt || null,
      validUntil: shop.plan?.expiresAt ? new Date(shop.plan.expiresAt).toLocaleDateString() : 'Active',
      role: shop.role || 'business',
      createdAt: shop.createdAt || null,
    };
  }

  /**
   * PUT /api/shops/:id
   */
  async updateShop(id, payload) {
    const sanitized = { ...payload };
    delete sanitized.password;
    delete sanitized._id;
    delete sanitized.id;

    const response = await this.requestWithRetry(`/api/shops/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(sanitized),
    }, 2);

    if (response && response.password) {
      delete response.password;
    }
    return response;
  }

  /**
   * Update business subscription status & plan
   */
  async updateShopSubscription(id, subscriptionPayload) {
    try {
      return await this.requestWithRetry(`/api/shops/${encodeURIComponent(id)}/subscription`, {
        method: 'PATCH',
        body: JSON.stringify(subscriptionPayload),
      }, 2);
    } catch (patchErr) {
      if (patchErr.statusCode === 404 || patchErr.statusCode === 405) {
        return await this.requestWithRetry(`/api/shops/${encodeURIComponent(id)}/subscription`, {
          method: 'PUT',
          body: JSON.stringify(subscriptionPayload),
        }, 2);
      }
      throw patchErr;
    }
  }

  /**
   * DELETE /api/shops/:id
   */
  async deleteShop(id) {
    return await this.requestWithRetry(`/api/shops/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }, 2);
  }
}

module.exports = new RedCarpetService();
