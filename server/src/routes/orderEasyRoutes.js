// ==============================================================================
// OrderEasy Management Routes — Final QMS
// Central Super Admin API integration for OrderEasy Franchise & Restaurant Systems
// ==============================================================================

const express = require('express');
const { body, param, query } = require('express-validator');
const { authenticateSuperAdmin } = require('../middleware/auth');
const { handleValidationErrors } = require('../middleware/validate');
const { logAdminActivity } = require('../utils/auditLogger');
const orderEasyService = require('../services/orderEasyService');
const organizationService = require('../services/organizationService');
const { prisma, withDbRetry } = require('../config/prisma');

const router = express.Router();

// Enforce Super Admin authentication on all OrderEasy routes
router.use(authenticateSuperAdmin);

function formatOrderEasyPlan(plan) {
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description || '',
    price: Number(plan.price),
    currency: plan.currency || 'INR',
    validityDuration: plan.validityDuration,
    billingPeriodUnit: plan.billingPeriodUnit || 'Month',
    durationDays: plan.durationDays || (plan.validityDuration ? plan.validityDuration * 30 : 30),
    status: plan.status,
    product: plan.product || 'ORDEREASY',
    orderEasyPlanId: plan.orderEasyPlanId || null,
    features: ['Unlimited Orders', 'Complete Menu Management', 'Multi-Outlet Support', 'Real-time Analytics'],
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
  };
}

// ==============================================================================
// 1. Connection & Diagnostics
// ==============================================================================

/**
 * GET /api/ordereasy/status
 * Check live OrderEasy integration, connectivity, and authentication status
 */
router.get('/status', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const forceRefresh = req.query.refresh === 'true';
    const status = await orderEasyService.getStatus(forceRefresh);
    return res.status(200).json({
      success: true,
      data: status,
    });
  } catch (err) {
    next(err);
  }
});

// ==============================================================================
// 2. Organization / Business Management
// ==============================================================================

/**
 * GET /api/ordereasy/organizations
 * View OrderEasy businesses (merged central registry + live OrderEasy businesses)
 */
router.get('/organizations', async (req, res, next) => {
  try {
    const result = await organizationService.getMergedOrderEasyOrganizations(req.query);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/ordereasy/organizations/:id
 * View single OrderEasy business details (central + live data merged)
 */
router.get(
  '/organizations/:id',
  [param('id').trim().notEmpty().withMessage('Business ID is required.')],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const org = await organizationService.getOrganizationDetails('ORDEREASY', req.params.id);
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
 * POST /api/ordereasy/organizations
 * Onboard a new OrderEasy business with central QMS registration
 * Calls actual OrderEasy onboarding API: POST /api/main/superadmin/onboard
 */
router.post(
  '/organizations',
  [
    body('businessName').trim().notEmpty().withMessage('Business Name is required.'),
    body('ownerName').trim().notEmpty().withMessage('Owner Name is required.'),
    body('phone')
      .trim()
      .notEmpty()
      .withMessage('Valid phone number is required (min 10 digits).')
      .matches(/^(\+?[0-9\s-]{10,20})$/)
      .withMessage('Phone number must contain at least 10 digits.'),
    body('planId').notEmpty().withMessage('Subscription Plan is required.'),
    body('username')
      .optional({ checkFalsy: true })
      .trim()
      .isLength({ min: 3, max: 50 })
      .withMessage('Username must be between 3 and 50 characters.'),
    body('password')
      .optional({ checkFalsy: true })
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters.'),
    body('email')
      .optional({ checkFalsy: true })
      .trim()
      .isEmail()
      .withMessage('A valid email address is required.')
      .normalizeEmail(),
    body('outletName').optional().trim(),
    body('openingTime').optional().trim(),
    body('closingTime').optional().trim(),
    body('description').optional().trim(),
    body('image').optional().trim(),
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const {
        businessName,
        ownerName,
        phone,
        planId,
        username,
        password,
        email,
        outletName,
        openingTime,
        closingTime,
        description,
        image,
      } = req.body;

      // Verify selected plan exists in central catalog
      const plan = await withDbRetry((client) =>
        client.subscriptionPlan.findUnique({
          where: { id: planId },
        })
      );

      if (!plan) {
        return res.status(400).json({
          success: false,
          error: 'Please select an active subscription plan from the central catalog.',
          code: 'INVALID_SUBSCRIPTION_PLAN',
        });
      }

      if (plan.status !== 'Active') {
        return res.status(400).json({
          success: false,
          error: `The plan '${plan.name}' is inactive and cannot be assigned.`,
          code: 'PLAN_INACTIVE',
        });
      }

      // Generate slug from business name
      const baseSlug = businessName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 50);
      const slug = baseSlug.length >= 4 ? baseSlug : `${baseSlug || 'ordereasy'}-${Math.floor(1000 + Math.random() * 9000)}`;

      const result = await organizationService.createOrganization({
        product: 'ORDEREASY',
        name: businessName,
        ownerName,
        email: email || `${slug}@ordereasy.local`,
        slug,
        phone,
        planId,
        username,
        password,
        outletName,
        openingTime: openingTime || '09:00 AM',
        closingTime: closingTime || '11:00 PM',
        description: description || 'Delicious food and fast service',
        image,
      });

      // Audit log the creation
      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'ORDEREASY_ORG_CREATE',
        details: {
          businessName,
          ownerName,
          phone,
          slug,
          planId,
          planName: plan.name,
          orgId: result.organization.id,
        },
        req,
      });

      return res.status(201).json({
        success: true,
        message: `OrderEasy business '${businessName}' onboarded and registered successfully.`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ordereasy/organizations/reset-credentials
 * Reset credentials / password / phone / name / email for a shop admin
 */
router.post(
  '/organizations/reset-credentials',
  [
    body().custom((val) => {
      if (!val.phone && !val.username) {
        throw new Error('Either current phone number or username is required for account lookup.');
      }
      return true;
    }),
    body('newUsername').optional().trim().isLength({ min: 3 }),
    body('newPassword').optional().isLength({ min: 6 }).withMessage('New password must be at least 6 characters.'),
    body('newPhone').optional().trim().isLength({ min: 10 }),
    body('newName').optional().trim(),
    body('newEmail').optional().trim().isEmail(),
    body('unlock').optional().isBoolean(),
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const result = await orderEasyService.resetCredentials(req.body);

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'ORDEREASY_RESET_CREDENTIALS',
        details: {
          lookupPhone: req.body.phone,
          lookupUsername: req.body.username,
          updatedFields: Object.keys(req.body).filter((k) => req.body[k] !== undefined && k !== 'newPassword'),
          unlocked: req.body.unlock,
        },
        req,
      });

      return res.status(200).json({
        success: true,
        message: result.message || 'Admin credentials updated successfully.',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ordereasy/organizations/unlock
 * Manually unlock an admin account locked by failed password attempts
 */
router.post(
  '/organizations/unlock',
  [body('identifier').trim().notEmpty().withMessage('Username, phone number, or email is required.')],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const result = await orderEasyService.unlockAccount(req.body.identifier);

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'ORDEREASY_ACCOUNT_UNLOCK',
        details: { identifier: req.body.identifier },
        req,
      });

      return res.status(200).json({
        success: true,
        message: result.message || `Account unlocked successfully for ${req.body.identifier}.`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT & PATCH /api/ordereasy/organizations/:id/subscription
 * Renew or switch franchise subscription plan
 */
const handleOrderEasySubscriptionRenewal = async (req, res, next) => {
  try {
    const { planId } = req.body;
    if (!planId) {
      return res.status(400).json({
        success: false,
        error: 'Subscription Plan ID is required.',
      });
    }

    // Verify target plan exists in central catalog
    const plan = await withDbRetry((client) =>
      client.subscriptionPlan.findUnique({
        where: { id: planId },
      })
    );

    if (!plan) {
      return res.status(400).json({
        success: false,
        error: 'Selected plan was not found in the central subscription catalog.',
      });
    }

    if (plan.status !== 'Active') {
      return res.status(400).json({
        success: false,
        error: `Plan '${plan.name}' is inactive and cannot be assigned.`,
      });
    }

    const renewal = await organizationService.renewSubscription(
      req.params.id,
      planId,
      req.admin?.id
    );

    await logAdminActivity({
      adminId: req.admin?.id,
      action: 'ORDEREASY_SUBSCRIPTION_UPDATE',
      details: {
        organizationId: req.params.id,
        planId,
        planName: plan.name,
      },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Subscription for '${req.params.id}' updated and renewed successfully.`,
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
  handleOrderEasySubscriptionRenewal
);

router.patch(
  '/organizations/:id/subscription',
  [
    param('id').trim().notEmpty().withMessage('Business ID is required.'),
    body('planId').notEmpty().withMessage('Subscription Plan ID is required.'),
  ],
  handleValidationErrors,
  handleOrderEasySubscriptionRenewal
);

/**
 * DELETE /api/ordereasy/organizations/:id
 * Delete business from both Central Registry and OrderEasy
 */
router.delete(
  '/organizations/:id',
  [param('id').trim().notEmpty().withMessage('Business ID is required.')],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const result = await organizationService.deleteOrganization('ORDEREASY', req.params.id);

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'ORDEREASY_ORG_DELETE',
        details: { businessId: req.params.id },
        req,
      });

      return res.status(200).json({
        success: true,
        message: 'OrderEasy organization deleted successfully from Final QMS registry.',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ==============================================================================
// 3. OrderEasy Dedicated Subscription Plan Management
// Single Source of Truth in Final QMS PostgreSQL with Downstream Sync
// ==============================================================================

/**
 * GET /api/ordereasy/plans/active
 * Retrieve all active OrderEasy plans eligible for organization onboarding
 */
router.get('/plans/active', async (req, res, next) => {
  try {
    if (!prisma) {
      return res.status(503).json({
        success: false,
        error: 'Database connection is temporarily unavailable.',
      });
    }

    const activePlans = await withDbRetry((client) =>
      client.subscriptionPlan.findMany({
        where: {
          product: 'ORDEREASY',
          status: 'Active',
        },
        orderBy: { price: 'asc' },
      })
    );

    return res.status(200).json({
      success: true,
      data: activePlans.map(formatOrderEasyPlan),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/ordereasy/plans
 * List all OrderEasy subscription plans with optional status filter
 */
router.get(
  '/plans',
  [
    query('status')
      .optional()
      .isIn(['Active', 'Inactive', 'ALL', 'all'])
      .withMessage("Status filter must be 'Active', 'Inactive', or 'ALL'."),
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      if (!prisma) {
        return res.status(503).json({
          success: false,
          error: 'Database connection is temporarily unavailable.',
        });
      }

      const statusFilter = req.query.status;
      const whereClause = { product: 'ORDEREASY' };

      if (statusFilter && statusFilter.toUpperCase() !== 'ALL') {
        whereClause.status = statusFilter === 'Active' ? 'Active' : 'Inactive';
      }

      const plans = await withDbRetry((client) =>
        client.subscriptionPlan.findMany({
          where: whereClause,
          orderBy: [{ status: 'asc' }, { price: 'asc' }],
        })
      );

      return res.status(200).json({
        success: true,
        data: plans.map(formatOrderEasyPlan),
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/ordereasy/plans
 * Create a new OrderEasy subscription plan in PostgreSQL and sync downstream
 */
router.post(
  '/plans',
  [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Plan Name is required.')
      .isLength({ min: 2, max: 120 })
      .withMessage('Plan Name must be between 2 and 120 characters.'),
    body('description').optional({ nullable: true }).trim(),
    body('price')
      .notEmpty()
      .withMessage('Price / Amount (₹) is required.')
      .isFloat({ min: 0 })
      .withMessage('Price must be a valid non-negative number.'),
    body('durationDays')
      .notEmpty()
      .withMessage('Duration in Days is required.')
      .isInt({ min: 1, max: 3650 })
      .withMessage('Duration in Days must be between 1 and 3650 days (e.g. 30, 90, 180, 365).'),
    body('validityDuration')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Validity Duration must be a positive number.'),
    body('billingPeriodUnit')
      .optional()
      .customSanitizer((val) => val || 'Month'),
    body('status')
      .optional()
      .isIn(['Active', 'Inactive'])
      .withMessage("Plan Status must be 'Active' or 'Inactive'."),
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      if (!prisma) {
        return res.status(503).json({
          success: false,
          error: 'Database connection is temporarily unavailable.',
        });
      }

      const {
        name,
        description,
        price,
        durationDays,
        validityDuration,
        billingPeriodUnit = 'Month',
        status = 'Active',
      } = req.body;

      const numDays = parseInt(durationDays, 10);
      const calculatedMonths = validityDuration
        ? parseInt(validityDuration, 10)
        : Math.max(1, Math.round(numDays / 30));

      const billingCycle =
        numDays >= 360 ? 'YEARLY' : numDays >= 180 ? 'HALF_YEARLY' : numDays >= 90 ? 'QUARTERLY' : 'MONTHLY';

      // 1. Downstream OrderEasy Plan Provisioning (Section 6 Plan ID Mapping)
      let downstreamPlanId = null;
      try {
        const slug = `${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${numDays}d`;
        const downstreamRes = await orderEasyService.createPlan({
          name: name.trim(),
          slug,
          billingCycle,
          durationDays: numDays,
          price: parseFloat(price).toFixed(2),
          description: description ? description.trim() : '',
          isActive: status === 'Active',
        });
        downstreamPlanId = downstreamRes?.plan?.id || downstreamRes?.id || null;
      } catch (syncErr) {
        console.warn(`[OrderEasy Plan Downstream Sync Notice]: ${syncErr.message}. Plan created in Central Registry.`);
      }

      // 2. Authoritative PostgreSQL Persistence in final_qms
      const newPlan = await withDbRetry((client) =>
        client.subscriptionPlan.create({
          data: {
            product: 'ORDEREASY',
            name: name.trim(),
            description: description ? description.trim() : null,
            price: parseFloat(price),
            currency: 'INR',
            validityDuration: calculatedMonths,
            durationDays: numDays,
            billingPeriodUnit,
            status: status === 'Inactive' ? 'Inactive' : 'Active',
            orderEasyPlanId: downstreamPlanId,
          },
        })
      );

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'ORDEREASY_PLAN_CREATE',
        details: {
          planId: newPlan.id,
          name: newPlan.name,
          price: Number(newPlan.price),
          durationDays: newPlan.durationDays,
          orderEasyPlanId: downstreamPlanId,
        },
        req,
      });

      return res.status(201).json({
        success: true,
        message: `OrderEasy subscription plan '${newPlan.name}' created successfully.`,
        data: formatOrderEasyPlan(newPlan),
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/ordereasy/plans/:id
 * Update an existing OrderEasy subscription plan
 */
router.put(
  '/plans/:id',
  [
    param('id').isUUID().withMessage('Invalid Plan ID format.'),
    body('name').trim().notEmpty().withMessage('Plan Name is required.'),
    body('description').optional({ nullable: true }).trim(),
    body('price').notEmpty().isFloat({ min: 0 }).withMessage('Valid price is required.'),
    body('durationDays').notEmpty().isInt({ min: 1, max: 3650 }).withMessage('Valid duration in days is required.'),
    body('status').optional().isIn(['Active', 'Inactive']),
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      if (!prisma) {
        return res.status(503).json({
          success: false,
          error: 'Database connection is temporarily unavailable.',
        });
      }

      const existing = await withDbRetry((client) =>
        client.subscriptionPlan.findUnique({
          where: { id: req.params.id },
        })
      );

      if (!existing || existing.product !== 'ORDEREASY') {
        return res.status(404).json({
          success: false,
          error: 'OrderEasy subscription plan not found.',
        });
      }

      const { name, description, price, durationDays, status = existing.status } = req.body;
      const numDays = parseInt(durationDays, 10);
      const calculatedMonths = Math.max(1, Math.round(numDays / 30));

      // Downstream update if mapped
      if (existing.orderEasyPlanId) {
        try {
          await orderEasyService.updatePlan(existing.orderEasyPlanId, {
            name: name.trim(),
            durationDays: numDays,
            price: parseFloat(price).toFixed(2),
            description: description || '',
            isActive: status === 'Active',
          });
        } catch (err) {
          console.warn(`[OrderEasy Plan Downstream Update Notice]: ${err.message}`);
        }
      }

      const updated = await withDbRetry((client) =>
        client.subscriptionPlan.update({
          where: { id: req.params.id },
          data: {
            name: name.trim(),
            description: description !== undefined ? (description ? description.trim() : null) : existing.description,
            price: parseFloat(price),
            durationDays: numDays,
            validityDuration: calculatedMonths,
            status: status === 'Inactive' ? 'Inactive' : 'Active',
          },
        })
      );

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'ORDEREASY_PLAN_UPDATE',
        details: { planId: updated.id, name: updated.name, price: Number(updated.price) },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Plan '${updated.name}' updated successfully.`,
        data: formatOrderEasyPlan(updated),
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /api/ordereasy/plans/:id/status
 * Activate or deactivate an OrderEasy subscription plan
 */
router.patch(
  '/plans/:id/status',
  [param('id').isUUID().withMessage('Invalid Plan ID format.')],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      if (!prisma) {
        return res.status(503).json({
          success: false,
          error: 'Database connection is temporarily unavailable.',
        });
      }

      const existing = await withDbRetry((client) =>
        client.subscriptionPlan.findUnique({
          where: { id: req.params.id },
        })
      );

      if (!existing || existing.product !== 'ORDEREASY') {
        return res.status(404).json({
          success: false,
          error: 'OrderEasy subscription plan not found.',
        });
      }

      let newStatus = req.body.status;
      if (!newStatus && typeof req.body.isActive === 'boolean') {
        newStatus = req.body.isActive ? 'Active' : 'Inactive';
      }

      if (!['Active', 'Inactive'].includes(newStatus)) {
        return res.status(400).json({
          success: false,
          error: "Plan status must be 'Active' or 'Inactive'.",
        });
      }

      // Sync downstream
      if (existing.orderEasyPlanId) {
        try {
          await orderEasyService.updatePlan(existing.orderEasyPlanId, {
            isActive: newStatus === 'Active',
          });
        } catch (e) {}
      }

      const updated = await withDbRetry((client) =>
        client.subscriptionPlan.update({
          where: { id: req.params.id },
          data: { status: newStatus },
        })
      );

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'ORDEREASY_PLAN_STATUS_TOGGLE',
        details: { planId: updated.id, name: updated.name, status: updated.status },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Plan '${updated.name}' status set to ${updated.status}.`,
        data: formatOrderEasyPlan(updated),
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * DELETE /api/ordereasy/plans/:id
 * Delete an OrderEasy plan with safety validation
 */
router.delete(
  '/plans/:id',
  [param('id').isUUID().withMessage('Invalid Plan ID format.')],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      if (!prisma) {
        return res.status(503).json({
          success: false,
          error: 'Database connection is temporarily unavailable.',
        });
      }

      const existing = await withDbRetry((client) =>
        client.subscriptionPlan.findUnique({
          where: { id: req.params.id },
          include: {
            _count: {
              select: { organizations: true },
            },
          },
        })
      );

      if (!existing || existing.product !== 'ORDEREASY') {
        return res.status(404).json({
          success: false,
          error: 'OrderEasy subscription plan not found.',
        });
      }

      // Safeguard: Cannot delete plan if assigned to organizations
      if (existing._count?.organizations > 0) {
        return res.status(400).json({
          success: false,
          error: `Cannot delete plan '${existing.name}' because it is assigned to ${existing._count.organizations} organization(s). Set status to 'Inactive' instead.`,
          code: 'PLAN_IN_USE',
        });
      }

      // Delete downstream if mapped
      if (existing.orderEasyPlanId) {
        try {
          await orderEasyService.deletePlan(existing.orderEasyPlanId);
        } catch (e) {}
      }

      await withDbRetry((client) =>
        client.subscriptionPlan.delete({
          where: { id: req.params.id },
        })
      );

      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'ORDEREASY_PLAN_DELETE',
        details: { planId: req.params.id, name: existing.name },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `OrderEasy subscription plan '${existing.name}' deleted successfully.`,
        data: { id: req.params.id, name: existing.name },
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;

