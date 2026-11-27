// ==============================================================================
// Centralized Express Error Handling Middleware
// ==============================================================================

const env = require('../config/env');
const { isTransientDbError } = require('../config/prisma');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  console.error('[Unhandled Error]:', err);

  // Handle Multer upload errors
  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        error: 'File size exceeds the 2MB limit.',
        code: 'FILE_TOO_LARGE',
      });
    }
    return res.status(400).json({
      success: false,
      error: `File upload error: ${err.message}`,
      code: 'UPLOAD_ERROR',
    });
  }

  // Handle transient database availability errors (e.g. Neon cold-start wake-up or connection pool wait)
  if (
    err.name === 'PrismaClientInitializationError' ||
    err.code === 'DATABASE_UNAVAILABLE' ||
    err.statusCode === 503 ||
    isTransientDbError(err)
  ) {
    return res.status(503).json({
      success: false,
      error: 'Database server is temporarily unavailable or resuming from standby. Please retry in a few moments.',
      code: 'DATABASE_UNAVAILABLE',
    });
  }

  const statusCode = err.statusCode || (res.statusCode !== 200 ? res.statusCode : 500);
  const message = err.message || 'An unexpected server error occurred.';

  res.status(statusCode).json({
    success: false,
    error: message,
    code: err.code || 'INTERNAL_SERVER_ERROR',
    ...(err.service && { service: err.service }),
    ...(err.upstreamStatus !== undefined && { upstreamStatus: err.upstreamStatus }),
    ...(err.hasIntegrationKey !== undefined && { hasIntegrationKey: err.hasIntegrationKey }),
    ...(env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}

// 404 Route Not Found Handler
function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: `Endpoint not found: ${req.method} ${req.originalUrl}`,
    code: 'ROUTE_NOT_FOUND',
  });
}

module.exports = {
  errorHandler,
  notFoundHandler,
};
