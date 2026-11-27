// ==============================================================================
// Dashboard Summary Routes — Final QMS
// Retrieves genuine production database metrics from PostgreSQL (final_qms schema)
// and live connection diagnostics for MediScan and RedCarpet integrations.
// ==============================================================================

const express = require('express');
const { authenticateSuperAdmin } = require('../middleware/auth');
const mediscanService = require('../services/mediscanService');
const redcarpetService = require('../services/redcarpetService');
const orderEasyService = require('../services/orderEasyService');
const organizationService = require('../services/organizationService');
const { checkDatabaseConnection } = require('../config/prisma');

const router = express.Router();

/**
 * GET /api/dashboard/summary
 * Retrieves authoritative operational metrics and product statuses.
 * NEVER fabricates fake counts or mock data.
 */
router.get('/summary', authenticateSuperAdmin, async (req, res, next) => {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const [dbStatus, mediscanStatus, redcarpetStatus, orderEasyStatus, metrics] = await Promise.all([
      checkDatabaseConnection(forceRefresh),
      mediscanService.getStatus(forceRefresh),
      redcarpetService.getStatus(forceRefresh),
      orderEasyService.getStatus(forceRefresh),
      organizationService.getSummaryMetrics(),
    ]);

    const summary = {
      database: dbStatus,
      products: {
        mediscan: {
          isConfigured: mediscanStatus.isConfigured,
          isConnected: mediscanStatus.isConnected,
          statusText: mediscanStatus.isConnected ? 'Connected' : mediscanStatus.message,
          organizationCount: metrics.mediscanOrganizations,
          latencyMs: mediscanStatus.latencyMs,
          message: mediscanStatus.message,
        },
        redcarpet: {
          isConfigured: redcarpetStatus.isConfigured,
          isConnected: redcarpetStatus.isConnected,
          statusText: redcarpetStatus.isConnected ? 'Connected' : redcarpetStatus.message,
          organizationCount: metrics.redcarpetOrganizations,
          latencyMs: redcarpetStatus.latencyMs,
          message: redcarpetStatus.message,
        },
        ordereasy: {
          isConfigured: orderEasyStatus.isConfigured,
          isConnected: orderEasyStatus.isConnected,
          statusText: orderEasyStatus.isConnected ? 'Connected' : orderEasyStatus.message,
          organizationCount: metrics.ordereasyOrganizations,
          latencyMs: orderEasyStatus.latencyMs,
          message: orderEasyStatus.message,
        },
      },
      metrics: {
        totalOrganizations: {
          value: metrics.totalOrganizations,
          label: 'Total Organizations',
        },
        mediscanOrganizations: {
          value: metrics.mediscanOrganizations,
          label: 'MediScan Organizations',
        },
        redcarpetOrganizations: {
          value: metrics.redcarpetOrganizations,
          label: 'RedCarpet Organizations',
        },
        ordereasyOrganizations: {
          value: metrics.ordereasyOrganizations,
          label: 'OrderEasy Organizations',
        },
        activeSubscriptions: {
          value: metrics.activeSubscriptions,
          label: 'Active Subscriptions',
        },
        expiredSubscriptions: {
          value: metrics.expiredSubscriptions,
          label: 'Expired Subscriptions',
        },
        upcomingExpirations: {
          value: metrics.upcomingExpirations,
          label: 'Expiring in 30 Days',
        },
        activePlansCount: {
          value: metrics.activePlansCount,
          label: 'Active Subscription Plans',
        },
      },
      recentActivity: metrics.recentActivity,
      serverTime: new Date().toISOString(),
      superAdmin: {
        name: req.admin.name,
        email: req.admin.email,
        lastLoginAt: req.admin.lastLoginAt,
      },
    };

    return res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
