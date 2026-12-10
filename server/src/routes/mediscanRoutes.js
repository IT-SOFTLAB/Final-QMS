// ==============================================================================
// MediScan Management Routes — Final QMS
// Central Super Admin API integration for MediScan Healthcare Organizations
// ==============================================================================

const express = require('express');
const { body, param, query } = require('express-validator');
const { authenticateSuperAdmin } = require('../middleware/auth');
const { handleValidationErrors } = require('../middleware/validate');
const { logAdminActivity } = require('../utils/auditLogger');
const mediscanService = require('../services/mediscanService');
const organizationService = require('../services/organizationService');
const { prisma } = require('../config/prisma');

const router = express.Router();

// Enforce Super Admin authentication on all MediScan routes
router.use(authenticateSuperAdmin);

/**
 * GET /api/mediscan/status
 * Check live MediScan integration, connectivity, and authentication status
 */
router.get('/status', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const status = await mediscanService.getStatus();
    return res.status(200).json({
      success: true,
      data: status,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/mediscan/organizations
 * View MediScan organizations (merged central registry + live MediScan tenants)
 */
router.get('/organizations', async (req, res, next) => {
  try {
    const result = await organizationService.getMergedMediScanOrganizations(req.query);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/mediscan/organizations/:orgName
 * View single MediScan organization details (central + live data merged)
 */
router.get('/organizations/:orgName', async (req, res, next) => {
  try {
    const org = await organizationService.getOrganizationDetails('MEDISCAN', req.params.orgName);
    return res.status(200).json({
      success: true,
      data: org,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/mediscan/organizations/:webName/subscription
 * View organization subscription status directly from MediScan
 */
router.get('/organizations/:webName/subscription', async (req, res, next) => {
  try {
    const sub = await mediscanService.getOrganizationSubscription(req.params.webName);
    return res.status(200).json({
      success: true,
      data: sub,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/mediscan/organizations/:webName/transactions
 * View organization transactions from MediScan
 */
router.get('/organizations/:webName/transactions', async (req, res, next) => {
  try {
    const tx = await mediscanService.getTransactions(req.params.webName, req.query);
    return res.status(200).json({
      success: true,
      data: tx,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/mediscan/organizations
 * Create a new MediScan organization with central subscription assignment
 */
router.post(
  '/organizations',
  [
    body('doctorName').trim().notEmpty().withMessage('Doctor / Administrator Name is required.'),
    body('orgEmail').trim().isEmail().withMessage('A valid Admin / Organization email is required.'),
    body('adminPassword')
      .custom((value, { req }) => {
        const pwd = value || req.body.password || '';
        if (!pwd || String(pwd).length < 6) {
          throw new Error('Admin Password is required and must be at least 6 characters.');
        }
        return true;
      }),
    body('doctorWebName')
      .trim()
      .isLength({ min: 4, max: 200 })
      .withMessage('Organization Web Name / Slug must be between 4 and 200 characters.')
      .matches(/^[a-z0-9-]+$/i)
      .withMessage('Organization Web Name / Slug must contain only lowercase letters, numbers, and hyphens.'),
    body('phone')
      .trim()
      .notEmpty()
      .withMessage('Contact Phone number is required.'),
    body('planId').notEmpty().withMessage('Subscription Plan is required.'),
    body('orgType').optional().isIn(['HOSPITAL', 'OTHER']).withMessage("Organization Type must be 'HOSPITAL' or 'OTHER'."),
    body('businessType').optional().trim(),
    body('description').optional().trim(),
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const result = await organizationService.createOrganization({
        product: 'MEDISCAN',
        doctorName: req.body.doctorName,
        orgEmail: req.body.orgEmail,
        adminPassword: req.body.adminPassword || req.body.password,
        doctorWebName: req.body.doctorWebName,
        phone: req.body.phone,
        planId: req.body.planId,
        orgType: req.body.orgType || 'HOSPITAL',
        businessType: req.body.businessType || 'individual',
        description: req.body.description || '',
      });

      // Audit log creation
      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'MEDISCAN_ORG_CREATE',
        details: {
          doctorWebName: req.body.doctorWebName,
          doctorName: req.body.doctorName,
          planId: req.body.planId,
          orgId: result.organization.id,
        },
        req,
      });

      return res.status(201).json({
        success: true,
        message: `MediScan organization '${req.body.doctorWebName}' created and registered successfully.`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/mediscan/organizations/:orgName
 * Update MediScan organization details
 */
router.put(
  '/organizations/:orgName',
  [
    param('orgName').trim().notEmpty().withMessage('Organization Name is required.'),
    body('doctorName').optional().trim().notEmpty().withMessage('Doctor Name cannot be empty.'),
    body('orgEmail').optional().trim().isEmail().withMessage('Valid email required.'),
    body('phone').optional().trim(),
    body('adminPassword')
      .optional({ values: 'falsy' })
      .isLength({ min: 6 })
      .withMessage('Admin Password must be at least 6 characters.'),
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const result = await organizationService.updateOrganization('MEDISCAN', req.params.orgName, req.body);

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'MEDISCAN_ORG_UPDATE',
        details: {
          doctorWebName: req.params.orgName,
          updatedFields: Object.keys(req.body),
        },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Organization '${req.params.orgName}' updated successfully.`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/mediscan/organizations/:orgName/status
 * Activate or Deactivate a MediScan organization
 */
router.patch(
  '/organizations/:orgName/status',
  [param('orgName').trim().notEmpty().withMessage('Organization Name is required.')],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const result = await organizationService.toggleOrganizationStatus(
        'MEDISCAN',
        req.params.orgName,
        req.body
      );

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'MEDISCAN_ORG_STATUS_TOGGLE',
        details: {
          doctorWebName: req.params.orgName,
          status: result.status,
          enabled: result.enabled,
        },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Organization '${req.params.orgName}' status set to ${result.status}.`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/mediscan/organizations/:orgName/subscription
 * Assign or renew an organization's subscription plan
 */
router.put(
  '/organizations/:orgName/subscription',
  [
    param('orgName').trim().notEmpty().withMessage('Organization Name is required.'),
    body('planId').notEmpty().withMessage('Subscription Plan is required.'),
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const renewal = await organizationService.renewSubscription(
        req.params.orgName,
        req.body.planId,
        req.admin?.id
      );

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'MEDISCAN_SUBSCRIPTION_UPDATE',
        details: { orgSlug: req.params.orgName, planId: req.body.planId },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Subscription for '${req.params.orgName}' updated and renewed successfully.`,
        data: renewal,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * DELETE /api/mediscan/organizations/:orgName
 * Delete organization from MediScan and Central Registry
 */
router.delete(
  '/organizations/:orgName',
  [param('orgName').trim().notEmpty().withMessage('Organization Name is required.')],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const cleanSlug = req.params.orgName.toLowerCase().trim();

      // Delete from MediScan downstream database and Final QMS Central Registry
      const result = await organizationService.deleteOrganization('MEDISCAN', cleanSlug);

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'MEDISCAN_ORG_DELETE',
        details: { doctorWebName: cleanSlug },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Organization '${cleanSlug}' deleted successfully.`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
