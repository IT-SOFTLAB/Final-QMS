// ==============================================================================
// Prisma Client Singleton & Connection Health Check — Final QMS
// Neon PostgreSQL connection stabilization with connection pooling & retry protection
// ==============================================================================

const { PrismaClient } = require('@prisma/client');
const env = require('./env');

/**
 * Normalizes Neon PostgreSQL connection URL with optimal connection parameters.
 * Neon serverless compute instances suspend when idle (scale-to-zero).
 * Setting connect_timeout=15 ensures Prisma allows Neon compute sufficient
 * time to resume from standby without throwing intermittent P1001 errors.
 */
function getResilientDatabaseUrl() {
  const rawUrl = env.DATABASE_URL || '';
  if (!rawUrl) return rawUrl;

  try {
    const url = new URL(rawUrl);
    // Setting connect_timeout=30 ensures Prisma allows Neon compute sufficient
    // time to resume from standby without throwing intermittent P1001 errors.
    url.searchParams.set('connect_timeout', '30');
    // pool_timeout=30 allows queries to wait for connection acquisition during wake-up spikes
    url.searchParams.set('pool_timeout', '30');
    // Respect DB_POOL_MAX from environment (defaulting to 10 for responsive concurrency without connection exhaustion)
    const poolLimit = env.DB_POOL_MAX && env.DB_POOL_MAX > 0 ? String(env.DB_POOL_MAX) : '10';
    if (!url.searchParams.has('connection_limit')) {
      url.searchParams.set('connection_limit', poolLimit);
    }
    // Neon PgBouncer pooler mode
    if (url.hostname.includes('-pooler.')) {
      if (!url.searchParams.has('pgbouncer')) {
        url.searchParams.set('pgbouncer', 'true');
      }
      // PgBouncer pooler does not support SCRAM channel binding
      if (url.searchParams.has('channel_binding')) {
        url.searchParams.delete('channel_binding');
      }
    }
    return url.toString();
  } catch (e) {
    return rawUrl;
  }
}

// Global singleton pattern to prevent multiple PrismaClient instances in Node.js
let prisma = global.__finalQmsPrismaSingleton;

if (!prisma) {
  try {
    prisma = new PrismaClient({
      datasources: {
        db: {
          url: getResilientDatabaseUrl(),
        },
      },
      log: [
        { emit: 'event', level: 'error' },
        { emit: 'event', level: 'warn' },
      ],
    });

    // Event-based connection diagnostics without logging credentials or secrets
    prisma.$on('error', (e) => {
      const msg = e.message || '';
      if (
        msg.includes('Error { kind: Closed, cause: None }') ||
        msg.includes('kind: Closed') ||
        msg.includes('10054') ||
        msg.includes('forcibly closed')
      ) {
        console.warn(
          `[Prisma Diagnostic] [${new Date().toISOString()}] Pooled connection was closed or reset by remote host. Pool will acquire a fresh connection automatically.`
        );
      } else {
        const sanitized = msg.replace(/postgresql:\/\/[^@]+@/gi, 'postgresql://***:***@');
        console.error(`[Prisma Error] [${new Date().toISOString()}]:`, sanitized);
      }
    });

    prisma.$on('warn', (e) => {
      const sanitized = (e.message || '').replace(/postgresql:\/\/[^@]+@/gi, 'postgresql://***:***@');
      console.warn(`[Prisma Warning] [${new Date().toISOString()}]:`, sanitized);
    });

    global.__finalQmsPrismaSingleton = prisma;
  } catch (error) {
    console.error('[Prisma Client Init Error]:', error.message);
    prisma = null;
  }
}

/**
 * Checks whether an error is a transient connection failure (e.g. Neon cold-start, remote reset 10054, or pool wait)
 */
function isTransientDbError(err) {
  if (!err) return false;
  const msg = (err.message || '').toLowerCase();
  const code = err.code || '';
  const name = err.name || '';

  return (
    code === 'P1001' || // Can't reach database server
    code === 'P1002' || // Database server timed out
    code === 'P1008' || // Operations timed out
    code === 'P1011' || // Error opening a TLS connection
    code === 'P1017' || // Server has closed the connection
    code === 'P2024' || // Timed out fetching a new connection from the connection pool
    code === 'P2028' || // Transaction already closed / transaction timeout
    code === 'P2034' || // Transaction failed due to write conflict / deadlock
    code === 'P2037' || // Too many database connections opened
    name === 'PrismaClientInitializationError' ||
    name === 'PrismaClientRustPanicError' ||
    msg.includes("can't reach database server") ||
    msg.includes('connection timed out') ||
    msg.includes('connection closed') ||
    msg.includes('connection reset') ||
    msg.includes('forcibly closed') ||
    msg.includes('server has closed the connection') ||
    msg.includes('10054') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('endpoint is disabled') ||
    msg.includes('timed out fetching a new connection') ||
    msg.includes('kind: closed') ||
    msg.includes('prepared statement') ||
    msg.includes('broken pipe') ||
    msg.includes('connection terminated') ||
    msg.includes('socket has been ended')
  );
}

/**
 * Safely executes a database query with bounded retries and exponential backoff with jitter
 * for transient Neon connection cold-starts and connection pool blips.
 *
 * @param {Function} queryFn - Async callback executing a Prisma query
 * @param {number} [maxRetries=3] - Maximum retries on transient connection error
 * @param {number} [baseDelayMs=700] - Base delay before retrying
 * @returns {Promise<any>}
 */
async function withDbRetry(queryFn, maxRetries = 3, baseDelayMs = 700) {
  let attempt = 0;
  while (true) {
    try {
      return await queryFn(prisma);
    } catch (err) {
      attempt++;
      if (attempt <= maxRetries && isTransientDbError(err)) {
        // Exponential backoff with random jitter to prevent concurrent thundering herd on pool
        const jitter = Math.floor(Math.random() * 300);
        const delay = baseDelayMs * Math.pow(2, attempt - 1) + jitter;
        console.warn(
          `[Neon PostgreSQL] Transient connection error (${err.code || err.name || 'TRANSIENT_DB_ERROR'}). Retrying in ${delay}ms (Attempt ${attempt}/${maxRetries})...`
        );

        // On closed connection or pool starvation, prompt Prisma to re-prime the connection
        if (err.code === 'P1017' || err.code === 'P1001' || err.code === 'P2024') {
          try {
            await prisma?.$connect();
          } catch {
            // Non-blocking, subsequent retry will attempt connection
          }
        }

        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }
}

let _dbCheckCache = null;
let _dbCheckCacheExpiry = 0;
const DB_CHECK_TTL_MS = 30000; // 30 seconds

/**
 * Checks PostgreSQL database connectivity with latency measurement
 * Cached for 30s to avoid redundant remote ping waterfalls
 * @param {boolean} [forceRefresh=false]
 * @returns {Promise<{ connected: boolean, message: string, latencyMs?: number }>}
 */
async function checkDatabaseConnection(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && _dbCheckCache && _dbCheckCacheExpiry > now) {
    return _dbCheckCache;
  }

  const setCache = (res) => {
    _dbCheckCache = res;
    _dbCheckCacheExpiry = Date.now() + DB_CHECK_TTL_MS;
    return res;
  };

  if (!prisma) {
    return setCache({
      connected: false,
      message: 'Prisma client is not initialized. Please run `npx prisma generate`.',
    });
  }

  const startTime = Date.now();
  try {
    await withDbRetry((client) => client.$queryRaw`SELECT 1`, 3, 700);
    const latencyMs = Date.now() - startTime;
    return setCache({
      connected: true,
      latencyMs,
      message: `PostgreSQL database connected successfully (${latencyMs}ms).`,
    });
  } catch (err) {
    const latencyMs = Date.now() - startTime;
    return setCache({
      connected: false,
      latencyMs,
      message: `Database connection failed (${latencyMs}ms): ${err.message}. Neon compute may be resuming.`,
    });
  }
}

module.exports = {
  prisma,
  withDbRetry,
  isTransientDbError,
  checkDatabaseConnection,
};
