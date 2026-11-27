// ==============================================================================
// Authentication Middleware — Single Super Admin Role Verification
// ==============================================================================

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { prisma, withDbRetry, isTransientDbError } = require('../config/prisma');
const crypto = require('crypto');

// In-memory cache for authenticated Super Admin accounts
// Eliminates connection pool starvation caused by parallel frontend requests
const adminCache = new Map();
const ADMIN_CACHE_TTL_MS = 15000; // 15 seconds

function getCachedAdmin(adminId) {
  const cached = adminCache.get(adminId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.admin;
  }
  adminCache.delete(adminId);
  return null;
}

function setCachedAdmin(adminId, admin) {
  adminCache.set(adminId, {
    admin,
    expiresAt: Date.now() + ADMIN_CACHE_TTL_MS,
  });
}

function clearAdminCache(adminId = null) {
  if (adminId) {
    adminCache.delete(adminId);
  } else {
    adminCache.clear();
  }
}

/**
 * Middleware to authenticate requests using JWT or Server-to-Server Integration Key
 * Checks x-qms-integration-key, Authorization header, or cookies, verifies Super Admin role and active status
 */
async function authenticateSuperAdmin(req, res, next) {
  try {
    // 0. Check Server-to-Server Integration Key (for product-to-product API calls)
    const integrationKey = req.headers['x-qms-integration-key'];
    if (integrationKey) {
      const expectedKey = (
        process.env.MEDISCAN_QMS_INTEGRATION_KEY ||
        env.MEDISCAN_QMS_INTEGRATION_KEY ||
        env.INTERNAL_SERVICE_SECRET ||
        ''
      ).trim();

      if (!expectedKey) {
        return res.status(401).json({
          success: false,
          error: 'Server-to-server integration key is not configured on this server.',
          code: 'INTEGRATION_NOT_CONFIGURED',
        });
      }

      const providedHash = crypto.createHash('sha256').update(integrationKey.trim()).digest();
      const expectedHash = crypto.createHash('sha256').update(expectedKey).digest();

      if (crypto.timingSafeEqual(providedHash, expectedHash)) {
        req.admin = {
          id: 'server-integration-identity',
          name: 'Server-to-Server Integration',
          email: 'integration@system.local',
          role: 'SUPER_ADMIN',
          isIntegration: true,
        };
        return next();
      }

      return res.status(401).json({
        success: false,
        error: 'Invalid or unauthorized integration key.',
        code: 'INVALID_INTEGRATION_KEY',
      });
    }

    let token = null;

    // 1. Check Authorization Bearer header
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }
    // 2. Fallback to HTTP-only cookie if available
    else if (req.cookies && req.cookies.final_qms_token) {
      token = req.cookies.final_qms_token;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required. No session token provided.',
        code: 'UNAUTHENTICATED',
      });
    }

    // Verify JWT
    let decoded;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET);
    } catch (jwtErr) {
      if (jwtErr.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          error: 'Session expired. Please log in again.',
          code: 'TOKEN_EXPIRED',
        });
      }
      return res.status(401).json({
        success: false,
        error: 'Invalid authentication token.',
        code: 'INVALID_TOKEN',
      });
    }

    // Ensure database client is ready
    if (!prisma) {
      return res.status(503).json({
        success: false,
        error: 'Database connection is temporarily unavailable.',
        code: 'DATABASE_UNAVAILABLE',
      });
    }

    // Check fast cache first to avoid hammering the DB pool on concurrent requests
    let admin = getCachedAdmin(decoded.id);

    if (!admin) {
      // Look up the Super Admin account in PostgreSQL with retry for transient connection issues
      admin = await withDbRetry(
        (client) =>
          client.superAdmin.findUnique({
            where: { id: decoded.id },
            select: {
              id: true,
              email: true,
              name: true,
              role: true,
              avatarUrl: true,
              isActive: true,
              lastLoginAt: true,
              createdAt: true,
            },
          }),
        2,
        500
      );

      if (admin && admin.isActive && admin.role === 'SUPER_ADMIN') {
        setCachedAdmin(decoded.id, admin);
      }
    }

    if (!admin) {
      return res.status(401).json({
        success: false,
        error: 'Super Admin account not found or was revoked.',
        code: 'USER_NOT_FOUND',
      });
    }

    if (!admin.isActive) {
      clearAdminCache(decoded.id);
      return res.status(403).json({
        success: false,
        error: 'This Super Admin account has been deactivated.',
        code: 'ACCOUNT_DEACTIVATED',
      });
    }

    if (admin.role !== 'SUPER_ADMIN') {
      clearAdminCache(decoded.id);
      return res.status(403).json({
        success: false,
        error: 'Access denied. Super Admin privileges required.',
        code: 'FORBIDDEN',
      });
    }

    // Attach admin to request
    req.admin = admin;
    next();
  } catch (err) {
    console.error('[Auth Middleware Error]:', err);
    if (
      isTransientDbError(err) ||
      err.name === 'PrismaClientInitializationError' ||
      err.code === 'DATABASE_UNAVAILABLE' ||
      err.statusCode === 503
    ) {
      return res.status(503).json({
        success: false,
        error: 'Database server is temporarily unavailable or resuming from standby. Please retry in a few moments.',
        code: 'DATABASE_UNAVAILABLE',
      });
    }
    return res.status(500).json({
      success: false,
      error: 'An internal authentication error occurred.',
      code: 'AUTH_SERVER_ERROR',
    });
  }
}

module.exports = {
  authenticateSuperAdmin,
  clearAdminCache,
};
