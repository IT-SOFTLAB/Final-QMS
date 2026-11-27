// ==============================================================================
// Server Environment Configuration & Validation
// ==============================================================================

const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from server/.env or root .env
const serverEnvPath = path.resolve(__dirname, '../../.env');
const rootEnvPath = path.resolve(__dirname, '../../../.env');

dotenv.config({ path: serverEnvPath });
dotenv.config({ path: rootEnvPath });

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT, 10) || 5000,
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
    : [],

  // Database
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/final_qms?schema=public',
  DB_POOL_MAX: parseInt(process.env.DB_POOL_MAX, 10) || 10,
  DB_CONNECTION_TIMEOUT_MS: parseInt(process.env.DB_CONNECTION_TIMEOUT_MS, 10) || 15000,

  // JWT & Security
  JWT_SECRET: process.env.JWT_SECRET || 'final_qms_central_admin_jwt_secret_must_be_changed_in_prod_min_32_chars',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  COOKIE_SECRET: process.env.COOKIE_SECRET || 'final_qms_cookie_secret_key',
  COOKIE_SAME_SITE: (process.env.COOKIE_SAME_SITE || 'lax').toLowerCase(),

  // Initial Admin Bootstrap
  BOOTSTRAP_ADMIN_EMAIL: process.env.BOOTSTRAP_ADMIN_EMAIL || 'superadmin@finalqms.local',
  BOOTSTRAP_ADMIN_PASSWORD: process.env.BOOTSTRAP_ADMIN_PASSWORD || '',
  BOOTSTRAP_ADMIN_NAME: process.env.BOOTSTRAP_ADMIN_NAME || 'Super Administrator',

  // Service-to-Service Machine Authentication
  INTERNAL_SERVICE_SECRET:
    process.env.INTERNAL_SERVICE_SECRET ||
    process.env.QMS_INTEGRATION_KEY ||
    '30b6d1010e298ac0cc4565330ff48d58953244189bad6699bc1d4978ab23ff5f',

  // MediScan Product Integration
  MEDISCAN_BASE_URL: process.env.MEDISCAN_BASE_URL || process.env.MEDISCAN_API_BASE_URL || '',
  MEDISCAN_API_BASE_URL: process.env.MEDISCAN_BASE_URL || process.env.MEDISCAN_API_BASE_URL || '',
  MEDISCAN_SESSION_COOKIE: process.env.MEDISCAN_SESSION_COOKIE || '',
  MEDISCAN_API_KEY: process.env.MEDISCAN_API_KEY || '',
  MEDISCAN_API_TIMEOUT_MS: parseInt(process.env.MEDISCAN_API_TIMEOUT_MS, 10) || 15000,

  // RedCarpet Product Integration
  REDCARPET_BASE_URL: process.env.REDCARPET_BASE_URL || process.env.REDCARPET_API_BASE_URL || '',
  REDCARPET_API_BASE_URL: process.env.REDCARPET_BASE_URL || process.env.REDCARPET_API_BASE_URL || '',
  REDCARPET_API_KEY: process.env.REDCARPET_API_KEY || '',
  REDCARPET_API_TIMEOUT_MS: parseInt(process.env.REDCARPET_API_TIMEOUT_MS, 10) || 15000,

  // OrderEasy Product Integration
  ORDEREASY_BASE_URL: process.env.ORDEREASY_BASE_URL || process.env.ORDEREASY_API_BASE_URL || '',
  ORDEREASY_API_BASE_URL: process.env.ORDEREASY_BASE_URL || process.env.ORDEREASY_API_BASE_URL || '',
  ORDEREASY_SUPERADMIN_SECRET:
    process.env.ORDEREASY_SUPERADMIN_SECRET ||
    process.env.HASH_SECRET ||
    process.env.AUTH_SECRET ||
    'jhgytreswaqGVFCDXERTFVGYV3456Y7U8I9WAEZSXRDVBNHJ',
  ORDEREASY_API_TIMEOUT_MS: parseInt(process.env.ORDEREASY_API_TIMEOUT_MS, 10) || 15000,
};

// Production Configuration Hardening & Pre-flight Validation
function validateProductionConfig() {
  const isProduction = env.NODE_ENV === 'production';
  const errors = [];
  const warnings = [];

  const DEFAULT_JWT = 'final_qms_central_admin_jwt_secret_must_be_changed_in_prod_min_32_chars';
  const DEFAULT_COOKIE = 'final_qms_cookie_secret_key';

  if (isProduction) {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET === DEFAULT_JWT) {
      errors.push('JWT_SECRET must be set to a secure, unique random string in production (minimum 32 characters).');
    } else if (process.env.JWT_SECRET.length < 32) {
      errors.push(`JWT_SECRET is too short (${process.env.JWT_SECRET.length} chars). Minimum recommended is 32 characters.`);
    }

    if (!process.env.COOKIE_SECRET || process.env.COOKIE_SECRET === DEFAULT_COOKIE) {
      errors.push('COOKIE_SECRET must be set to a dedicated random secret in production (minimum 16 characters).');
    }

    if (!process.env.DATABASE_URL || process.env.DATABASE_URL.includes('localhost') || process.env.DATABASE_URL.includes('postgres:postgres@')) {
      errors.push('DATABASE_URL is set to a development/localhost placeholder. A managed PostgreSQL connection string is required in production.');
    }

    if (!process.env.CLIENT_URL || process.env.CLIENT_URL.includes('localhost')) {
      errors.push('CLIENT_URL must point to the authorized production frontend URL.');
    }

    if (!process.env.INTERNAL_SERVICE_SECRET || process.env.INTERNAL_SERVICE_SECRET.length < 32) {
      errors.push('INTERNAL_SERVICE_SECRET must be set to a secure, unique random string in production (minimum 32 characters) for service-to-service authentication.');
    }

    if (errors.length > 0) {
      const formatted = errors.map((e, idx) => `  ${idx + 1}. ${e}`).join('\n');
      throw new Error(`[CRITICAL] Production environment configuration errors detected:\n${formatted}\nSet the required environment variables before starting in production mode.`);
    }
  } else {
    // Development warnings
    if (env.JWT_SECRET === DEFAULT_JWT) {
      warnings.push('Using default development JWT_SECRET.');
    }
    if (env.COOKIE_SECRET === DEFAULT_COOKIE) {
      warnings.push('Using default development COOKIE_SECRET.');
    }
    if (warnings.length > 0) {
      console.warn(`[Config Warning] Development secrets active:\n${warnings.map((w) => `  - ${w}`).join('\n')}`);
    }
  }
}

validateProductionConfig();

module.exports = env;

