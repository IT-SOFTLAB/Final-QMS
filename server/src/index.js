// ==============================================================================
// Final QMS — Central Super Admin Portal Backend Server
// ==============================================================================

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');

const env = require('./config/env');
const { checkDatabaseConnection } = require('./config/prisma');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { generalApiLimiter } = require('./middleware/rateLimiter');

// Route Handlers
const authRoutes = require('./routes/authRoutes');
const accountRoutes = require('./routes/accountRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const mediscanRoutes = require('./routes/mediscanRoutes');
const redcarpetRoutes = require('./routes/redcarpetRoutes');
const orderEasyRoutes = require('./routes/orderEasyRoutes');
const subscriptionRoutes = require('./routes/subscriptionRoutes');

const app = express();

// Ensure uploads directory exists
const uploadsDir = path.resolve(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// ------------------------------------------------------------------------------
// Security & Middleware Configuration
// ------------------------------------------------------------------------------
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const allowedOrigins = [env.CLIENT_URL, ...env.ALLOWED_ORIGINS].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. curl, server-to-server health probes)
      if (!origin) return callback(null, true);

      // Check configured production origins
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      // In non-production only, permit local development hosts
      if (
        env.NODE_ENV !== 'production' &&
        (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'))
      ) {
        return callback(null, true);
      }

      return callback(new Error(`Origin ${origin} not permitted by CORS policy`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  })
);

if (env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

app.use(cookieParser(env.COOKIE_SECRET));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Apply rate limiting to all /api endpoints
app.use('/api', generalApiLimiter);

// Serve static uploaded assets (e.g. custom avatar pictures)
app.use('/uploads', express.static(uploadsDir));

// ------------------------------------------------------------------------------
// Health & Diagnostic Routes
// ------------------------------------------------------------------------------
app.get('/api/health', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const dbHealth = await checkDatabaseConnection();
  res.status(dbHealth.connected ? 200 : 503).json({
    status: dbHealth.connected ? 'ok' : 'degraded',
    service: 'Final QMS Central Super Admin Portal API',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    database: dbHealth,
  });
});

// ------------------------------------------------------------------------------
// Application API Routes
// ------------------------------------------------------------------------------
app.use('/api/auth', authRoutes);
app.use('/api/account', accountRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/mediscan', mediscanRoutes);
app.use('/api/redcarpet', redcarpetRoutes);
app.use('/api/ordereasy', orderEasyRoutes);
app.use('/api/subscriptions', subscriptionRoutes);

// ------------------------------------------------------------------------------
// Fallback & Error Handling
// ------------------------------------------------------------------------------
app.use(notFoundHandler);
app.use(errorHandler);

// Start server if run directly
if (require.main === module) {
  const server = app.listen(env.PORT, '0.0.0.0', async () => {
    console.log(`=======================================================`);
    console.log(`  Final QMS Central Super Admin Server running on port ${env.PORT}`);
    console.log(`  Environment: ${env.NODE_ENV}`);
    console.log(`  Client URL:  ${env.CLIENT_URL}`);
    console.log(`=======================================================`);

    // Check DB status on startup
    const dbStatus = await checkDatabaseConnection();
    if (dbStatus.connected) {
      console.log(`[DB SUCCESS] ${dbStatus.message}`);
    } else {
      console.warn(`[DB WARNING] ${dbStatus.message}`);
      console.warn(`[DB WARNING] Super Admin authentication requires a running PostgreSQL instance.`);
      console.warn(`[DB WARNING] Set DATABASE_URL and run \`npm run prisma:push && npm run bootstrap:admin\`.`);
    }
  });

  // Graceful shutdown
  const shutdown = async () => {
    console.log('\n[Server] Shutting down gracefully...');
    server.close(() => {
      console.log('[Server] Closed remaining connections.');
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = app;
