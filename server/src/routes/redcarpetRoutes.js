// ==============================================================================
// RedCarpet Management Routes — Final QMS
// Integrates with central organization registry & RedCarpet endpoints
// ==============================================================================

const express = require('express');
const { body, param, query } = require('express-validator');
const { authenticateSuperAdmin } = require('../middleware/auth');
const { handleValidationErrors } = require('../middleware/validate');
const { logAdminActivity } = require('../utils/auditLogger');
const redcarpetService = require('../services/redcarpetService');
const organizationService = require('../services/organizationService');

const router = express.Router();

// Apply Super Admin authentication to all RedCarpet routes
router.use(authenticateSuperAdmin);

/**
 * GET /api/redcarpet/status
 * Check live RedCarpet integration, connectivity, and diagnostics
 */
router.get('/status', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const status = await redcarpetService.getStatus();
    return res.status(200).json({
      success: true,
      data: status,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/redcarpet/organizations
 * View RedCarpet businesses (merged central registry + live RedCarpet shops)
 */
router.get('/organizations', async (req, res, next) => {
  try {
    const result = await organizationService.getMergedRedCarpetOrganizations(req.query);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/redcarpet/organizations/:id
 * View single RedCarpet business details (central + live data merged)
 */
router.get(
  '/organizations/:id',
  [param('id').trim().notEmpty().withMessage('Business ID is required.')],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const org = await organizationService.getOrganizationDetails('REDCARPET', req.params.id);
      return res.status(200).json({
        success: true,
        data: org,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/redcarpet/organizations
 * Onboard a new RedCarpet business with central QMS registration
 */
router.post(
  '/organizations',
  [
    body('title').optional().trim(),
    body('businessName').optional().trim(),
    body('email')
      .trim()
      .isEmail()
      .withMessage('A valid business email address is required.')
      .normalizeEmail(),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Business administrator password must be at least 6 characters long.'),
    body('planId')
      .notEmpty()
      .withMessage('A subscription plan from the QMS catalog is required.'),
    body('contactPhone')
      .trim()
      .notEmpty()
      .withMessage('Contact phone number is required.')
      .matches(/^(\+?[0-9\s-]{10,20})$/)
      .withMessage('Please provide a valid contact phone number with at least 10 digits.'),
    body('phone').optional().trim(),
    body('city').optional().trim(),
    body('address').optional().trim(),
    body('description').optional().trim(),
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const {
        title,
        businessName,
        email,
        password,
        planId,
        contactPhone,
        phone,
        city,
        address,
        description,
      } = req.body;

      const resolvedTitle = (title || businessName || '').trim();
      if (!resolvedTitle) {
        return res.status(400).json({
          success: false,
          error: 'Business Name is required.',
          code: 'VALIDATION_ERROR',
        });
      }

      // Generate clean slug from business title
      const baseSlug = resolvedTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 50);
      const slug = baseSlug.length >= 4 ? baseSlug : `${baseSlug || 'business'}-${Math.floor(1000 + Math.random() * 9000)}`;

      const result = await organizationService.createOrganization({
        product: 'REDCARPET',
        name: resolvedTitle,
        email,
        slug,
        phone: phone || contactPhone,
        planId,
        password,
        city: city || '',
        address: address || '',
        description: description || '',
      });

      // Audit log the onboarding (passwords never logged!)
      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'REDCARPET_ORG_CREATE',
        details: {
          title: resolvedTitle,
          email,
          slug,
          planId,
          orgId: result.organization.id,
        },
        req,
      });

      return res.status(201).json({
        success: true,
        message: `Business '${resolvedTitle}' onboarded and registered successfully.`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/redcarpet/organizations/:id
 * Update business details
 */
router.put(
  '/organizations/:id',
  [param('id').trim().notEmpty().withMessage('Business ID is required.')],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const result = await organizationService.updateOrganization('REDCARPET', req.params.id, req.body);

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'REDCARPET_ORG_UPDATE',
        details: { businessId: req.params.id, updatedFields: Object.keys(req.body) },
        req,
      });

      return res.status(200).json({
        success: true,
        message: 'Business updated successfully.',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/redcarpet/organizations/:id/status
 * Activate or Deactivate a RedCarpet business
 */
router.patch(
  '/organizations/:id/status',
  [param('id').trim().notEmpty().withMessage('Business ID is required.')],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const result = await organizationService.toggleOrganizationStatus(
        'REDCARPET',
        req.params.id,
        req.body
      );

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'REDCARPET_ORG_STATUS_TOGGLE',
        details: {
          businessId: req.params.id,
          status: result.status,
          enabled: result.enabled,
        },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Business status set to ${result.status}.`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT & PATCH /api/redcarpet/organizations/:id/subscription
 * Assign or renew business subscription from central QMS catalog
 */
const handleSubscriptionRenewal = async (req, res, next) => {
  try {
    const planId = req.body.planId;
    if (!planId) {
      return res.status(400).json({
        success: false,
        error: 'Subscription Plan ID is required.',
      });
    }

    const renewal = await organizationService.renewSubscription(
      req.params.id,
      planId,
      req.admin?.id
    );

    await logAdminActivity({
      adminId: req.admin?.id,
      action: 'REDCARPET_SUBSCRIPTION_UPDATE',
      details: { businessId: req.params.id, planId },
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Subscription updated and renewed successfully.',
      data: renewal,
    });
  } catch (err) {
    next(err);
  }
};

router.put(
  '/organizations/:id/subscription',
  [
    param('id').trim().notEmpty().withMessage('Business ID is required.'),
    body('planId').notEmpty().withMessage('Subscription Plan ID is required.'),
  ],
  handleValidationErrors,
  handleSubscriptionRenewal
);

router.patch(
  '/organizations/:id/subscription',
  [
    param('id').trim().notEmpty().withMessage('Business ID is required.'),
    body('planId').notEmpty().withMessage('Subscription Plan ID is required.'),
  ],
  handleValidationErrors,
  handleSubscriptionRenewal
);

/**
 * DELETE /api/redcarpet/organizations/:id
 * Delete business from both RedCarpet and Central Registry
 */
router.delete(
  '/organizations/:id',
  [param('id').trim().notEmpty().withMessage('Business ID is required.')],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const result = await organizationService.deleteOrganization('REDCARPET', req.params.id);

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'REDCARPET_ORG_DELETE',
        details: { businessId: req.params.id },
        req,
      });

      return res.status(200).json({
        success: true,
        message: 'Business deleted successfully.',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
