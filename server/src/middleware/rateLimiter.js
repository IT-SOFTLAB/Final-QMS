// ==============================================================================
// Rate Limiting Middleware
// Protects authentication and API endpoints from brute-force & denial-of-service
// ==============================================================================

const rateLimit = require('express-rate-limit');

/**
 * Strict rate limiting for Super Admin login attempts
 * Limits each IP to 5 login requests per 15-minute window
 */
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Max 10 attempts per IP per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many login attempts from this IP address. Please try again after 15 minutes.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
});

/**
 * Standard rate limiter for general API endpoints
 */
const generalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many requests. Please slow down.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
});

module.exports = {
  loginRateLimiter,
  generalApiLimiter,
};
