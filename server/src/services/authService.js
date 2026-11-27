// ==============================================================================
// Super Admin Authentication & Account Service
// ==============================================================================

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { prisma, withDbRetry, isTransientDbError } = require('../config/prisma');
const { hashPassword, comparePassword } = require('../utils/password');

/**
 * Lazy helper to clear admin auth cache on mutations
 */
function invalidateAdminCache(adminId) {
  try {
    const { clearAdminCache } = require('../middleware/auth');
    if (typeof clearAdminCache === 'function') {
      clearAdminCache(adminId);
    }
  } catch (e) {
    // Non-blocking
  }
}

/**
 * Helper to log admin actions
 */
async function logActivity(adminId, action, details, ipAddress, userAgent) {
  try {
    if (!prisma) return;
    await withDbRetry((client) =>
      client.adminActivityLog.create({
        data: {
          adminId,
          action,
          details,
          ipAddress: ipAddress || null,
          userAgent: userAgent || null,
        },
      })
    );
  } catch (err) {
    console.error('[Activity Log Error]:', err.message);
  }
}

/**
 * Generate signed JWT for Super Admin
 */
function generateToken(admin) {
  return jwt.sign(
    {
      id: admin.id,
      email: admin.email,
      role: admin.role,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

/**
 * Login Super Admin
 */
async function loginSuperAdmin({ email, password, ipAddress, userAgent }) {
  if (!prisma) {
    const error = new Error('Database service is currently uninitialized or unavailable. Please check PostgreSQL connection.');
    error.statusCode = 503;
    error.code = 'DATABASE_UNAVAILABLE';
    throw error;
  }

  const normalizedEmail = email.trim().toLowerCase();
  let admin = null;

  try {
    admin = await withDbRetry((client) =>
      client.superAdmin.findUnique({
        where: { email: normalizedEmail },
      })
    );
  } catch (dbErr) {
    console.error(`[Auth Login Database Failure]: ${dbErr.code || dbErr.name} - ${dbErr.message}`);
    const isTransient = isTransientDbError(dbErr) || dbErr.name === 'PrismaClientInitializationError';
    const error = new Error(
      isTransient
        ? 'Database server is temporarily unavailable or resuming from standby. Please retry in a few moments.'
        : 'Database service error occurred during authentication.'
    );
    error.statusCode = 503;
    error.code = 'DATABASE_UNAVAILABLE';
    error.cause = dbErr;
    throw error;
  }

  if (!admin) {
    const error = new Error('Invalid email or password.');
    error.statusCode = 401;
    error.code = 'INVALID_CREDENTIALS';
    throw error;
  }

  if (!admin.isActive) {
    const error = new Error('This Super Admin account has been deactivated.');
    error.statusCode = 403;
    error.code = 'ACCOUNT_DEACTIVATED';
    throw error;
  }

  const isMatch = await comparePassword(password, admin.passwordHash);
  if (!isMatch) {
    const error = new Error('Invalid email or password.');
    error.statusCode = 401;
    error.code = 'INVALID_CREDENTIALS';
    throw error;
  }

  // Update lastLoginAt (safely non-blocking for login response if connection drops post-auth)
  try {
    await withDbRetry((client) =>
      client.superAdmin.update({
        where: { id: admin.id },
        data: { lastLoginAt: new Date() },
      })
    );
  } catch (updateErr) {
    console.warn(`[Auth Warning] Failed to update lastLoginAt for admin ${admin.id}: ${updateErr.message}`);
  }

  // Invalidate any stale cache for this admin
  invalidateAdminCache(admin.id);

  // Log activity safely
  await logActivity(admin.id, 'AUTH_LOGIN', 'Super Admin logged in', ipAddress, userAgent);

  const token = generateToken(admin);

  return {
    token,
    admin: {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
      avatarUrl: admin.avatarUrl,
      lastLoginAt: admin.lastLoginAt,
      createdAt: admin.createdAt,
    },
  };
}

/**
 * Update Super Admin Profile (Name and Email)
 */
async function updateProfile({ adminId, name, email, ipAddress, userAgent }) {
  if (!prisma) {
    throw new Error('Database connection is not initialized.');
  }

  const normalizedEmail = email.trim().toLowerCase();

  // Check if another admin already uses this email
  const existing = await withDbRetry((client) =>
    client.superAdmin.findFirst({
      where: {
        email: normalizedEmail,
        NOT: { id: adminId },
      },
    })
  );

  if (existing) {
    const error = new Error('A Super Admin account with this email address already exists.');
    error.statusCode = 409;
    error.code = 'EMAIL_ALREADY_EXISTS';
    throw error;
  }

  const updatedAdmin = await withDbRetry((client) =>
    client.superAdmin.update({
      where: { id: adminId },
      data: {
        name: name.trim(),
        email: normalizedEmail,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        avatarUrl: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    })
  );

  invalidateAdminCache(adminId);

  // Re-generate token so email change is reflected without breaking current session
  const newToken = generateToken(updatedAdmin);

  await logActivity(
    adminId,
    'UPDATE_PROFILE',
    `Updated profile: ${name} (${normalizedEmail})`,
    ipAddress,
    userAgent
  );

  return {
    admin: updatedAdmin,
    token: newToken,
  };
}

/**
 * Change Super Admin Password
 */
async function changePassword({ adminId, currentPassword, newPassword, ipAddress, userAgent }) {
  if (!prisma) {
    throw new Error('Database connection is not initialized.');
  }

  const admin = await withDbRetry((client) =>
    client.superAdmin.findUnique({
      where: { id: adminId },
    })
  );

  if (!admin) {
    const error = new Error('Super Admin account not found.');
    error.statusCode = 404;
    error.code = 'ADMIN_NOT_FOUND';
    throw error;
  }

  // Verify current password
  const isMatch = await comparePassword(currentPassword, admin.passwordHash);
  if (!isMatch) {
    const error = new Error('Current password does not match our records.');
    error.statusCode = 400;
    error.code = 'CURRENT_PASSWORD_INCORRECT';
    throw error;
  }

  // Hash new password
  const newHash = await hashPassword(newPassword);

  await withDbRetry((client) =>
    client.superAdmin.update({
      where: { id: adminId },
      data: { passwordHash: newHash },
    })
  );

  invalidateAdminCache(adminId);

  await logActivity(adminId, 'CHANGE_PASSWORD', 'Super Admin password was changed', ipAddress, userAgent);

  // Generate fresh token to keep session smooth
  const newToken = generateToken(admin);

  return {
    success: true,
    message: 'Password successfully updated.',
    token: newToken,
  };
}

/**
 * Update Super Admin Profile Picture / Avatar
 */
async function updateAvatar({ adminId, avatarUrl, ipAddress, userAgent }) {
  if (!prisma) {
    throw new Error('Database connection is not initialized.');
  }

  const updatedAdmin = await withDbRetry((client) =>
    client.superAdmin.update({
      where: { id: adminId },
      data: { avatarUrl },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        avatarUrl: true,
        lastLoginAt: true,
        createdAt: true,
      },
    })
  );

  invalidateAdminCache(adminId);

  await logActivity(adminId, 'UPDATE_AVATAR', 'Updated profile picture', ipAddress, userAgent);

  return updatedAdmin;
}

module.exports = {
  loginSuperAdmin,
  updateProfile,
  changePassword,
  updateAvatar,
  generateToken,
};
