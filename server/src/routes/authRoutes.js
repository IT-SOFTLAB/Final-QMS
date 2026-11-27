// ==============================================================================
// Super Admin Authentication Routes
// ==============================================================================

const express = require('express');
const { body } = require('express-validator');
const { loginRateLimiter } = require('../middleware/rateLimiter');
const { handleValidationErrors } = require('../middleware/validate');
const { authenticateSuperAdmin } = require('../middleware/auth');
const authService = require('../services/authService');
const { logAdminActivity } = require('../utils/auditLogger');
const env = require('../config/env');

const router = express.Router();

/**
 * Standard cookie configuration for central portal authentication
 */
function getAuthCookieOptions(maxAge = null) {
  const isSecure = env.NODE_ENV === 'production' || env.COOKIE_SAME_SITE === 'none';
  return {
    httpOnly: true,
    secure: isSecure,
    sameSite: env.COOKIE_SAME_SITE || 'lax',
    path: '/',
    ...(maxAge ? { maxAge } : {}),
  };
}

/**
 * POST /api/auth/login
 * Authenticates Super Admin with email and password
 */
router.post(
  '/login',
  loginRateLimiter,
  [
    body('email')
      .trim()
      .isEmail()
      .withMessage('A valid email address is required.')
      .normalizeEmail(),
    body('password')
      .notEmpty()
      .withMessage('Password is required.'),
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const ipAddress = req.ip || req.connection.remoteAddress;
      const userAgent = req.headers['user-agent'] || 'Unknown';

      const result = await authService.loginSuperAdmin({
        email,
        password,
        ipAddress,
        userAgent,
      });

      // Set HTTP-only cookie as an extra security layer
      res.cookie('final_qms_token', result.token, getAuthCookieOptions(7 * 24 * 60 * 60 * 1000));

      return res.status(200).json({
        success: true,
        message: 'Login successful.',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/auth/logout
 * Clears authentication session & cookie
 */
router.post('/logout', async (req, res) => {
  // Try to audit log the logout if token is present
  try {
    const authHeader = req.headers.authorization;
    const token = (authHeader && authHeader.startsWith('Bearer ')) ? authHeader.split(' ')[1] : req.cookies?.final_qms_token;
    if (token) {
      const jwt = require('jsonwebtoken');
      const decoded = jwt.decode(token);
      if (decoded && decoded.id) {
        await logAdminActivity({
          adminId: decoded.id,
          action: 'AUTH_LOGOUT',
          details: 'Super Admin logged out of Central Super Admin Portal',
          req,
        });
      }
    }
  } catch (err) {
    // Non-blocking logout audit error
  }

  res.clearCookie('final_qms_token', getAuthCookieOptions());

  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
});

/**
 * GET /api/auth/me
 * Retrieves current authenticated Super Admin session details
 */
router.get('/me', authenticateSuperAdmin, (req, res) => {
  return res.status(200).json({
    success: true,
    data: {
      admin: req.admin,
    },
  });
});

module.exports = router;
