// ==============================================================================
// Admin Audit Logging Utility — QMS
// Records administrative activities to PostgreSQL for security and compliance
// ==============================================================================

const { prisma, withDbRetry } = require('../config/prisma');

/**
 * Record an administrative activity log entry safely
 * Catches all errors so logging failures do not break primary transactions
 *
 * @param {Object} params
 * @param {string} params.adminId - ID of the acting Super Admin
 * @param {string} params.action - Identifier of the action (e.g. 'MEDISCAN_PLAN_ASSIGN')
 * @param {string|Object} [params.details] - Contextual detail string or JSON-serializable object
 * @param {import('express').Request} [params.req] - Express request object for IP and User-Agent
 */
async function logAdminActivity({ adminId, action, details, req }) {
  if (!prisma || !adminId || !action) return;

  try {
    let formattedDetails = details;
    if (typeof details === 'object' && details !== null) {
      formattedDetails = JSON.stringify(details);
    }

    const ipAddress = req ? (req.ip || req.connection?.remoteAddress || null) : null;
    const userAgent = req ? (req.headers?.['user-agent'] || null) : null;

    await withDbRetry(
      (client) =>
        client.adminActivityLog.create({
          data: {
            adminId,
            action,
            details: formattedDetails ? String(formattedDetails).slice(0, 1000) : null,
            ipAddress: ipAddress ? String(ipAddress).slice(0, 100) : null,
            userAgent: userAgent ? String(userAgent).slice(0, 255) : null,
          },
        }),
      1,
      400
    );
  } catch (err) {
    // Non-blocking warning: audit log failure must not abort the primary transaction
    console.warn(`[Audit Log Notice]: Failed to record ${action} for admin ${adminId}:`, err.message);
  }
}

module.exports = {
  logAdminActivity,
};
