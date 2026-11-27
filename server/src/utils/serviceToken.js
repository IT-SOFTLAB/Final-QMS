// ==============================================================================
// Service-to-Service Machine Authentication Utility — Final QMS
// Generates cryptographically signed, short-lived JWTs for downstream products
// ==============================================================================

const jwt = require('jsonwebtoken');
const env = require('../config/env');

const ISSUER = 'final_qms';
const TOKEN_EXPIRY_SECONDS = 300; // 5 minutes

/**
 * Generates an authoritative short-lived service JWT for authenticating
 * requests from Final QMS to MediScan or RedCarpet.
 *
 * @param {string} targetAudience - 'mediscan' | 'redcarpet'
 * @param {string[]} permissions - List of permitted actions (e.g. ['orgs:create', 'orgs:read'])
 * @returns {string} Signed JWT Bearer token
 */
function generateServiceToken(targetAudience, permissions = ['*']) {
  const secret = env.INTERNAL_SERVICE_SECRET;
  if (!secret) {
    throw new Error('[ServiceAuth Error] INTERNAL_SERVICE_SECRET is not configured on QMS server.');
  }

  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: ISSUER,
    aud: targetAudience,
    sub: 'final_qms_central_admin',
    permissions: Array.isArray(permissions) ? permissions : [permissions],
    iat: now,
    exp: now + TOKEN_EXPIRY_SECONDS,
  };

  return jwt.sign(payload, secret, { algorithm: 'HS256' });
}

/**
 * Builds the standard Authorization header object for service requests
 *
 * @param {string} targetAudience - 'mediscan' | 'redcarpet'
 * @param {string[]} permissions
 * @returns {{ Authorization: string }}
 */
function getServiceAuthHeader(targetAudience, permissions = ['*']) {
  const token = generateServiceToken(targetAudience, permissions);
  return {
    Authorization: `Bearer ${token}`,
  };
}

module.exports = {
  generateServiceToken,
  getServiceAuthHeader,
};

