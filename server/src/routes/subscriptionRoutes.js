// ==============================================================================
// Central Subscription Plans Management Routes — Final QMS
//
// SINGLE SOURCE OF TRUTH:
// The QMS Super Admin manages all subscription plans directly in PostgreSQL.
// Plans are common to both MediScan and RedCarpet products.
// All plans grant unlimited users/staff and full features without artificial limits.
// Differentiated solely by duration (months) and price (₹ INR).
// ==============================================================================

const express = require('express');
const { body, param, query } = require('express-validator');
const { authenticateSuperAdmin } = require('../middleware/auth');
const { handleValidationErrors } = require('../middleware/validate');
const { prisma, withDbRetry } = require('../config/prisma');
const { logAdminActivity } = require('../utils/auditLogger');
const orderEasyService = require('../services/orderEasyService');

const router = express.Router();

// Enforce Super Admin authentication on all subscription routes
router.use(authenticateSuperAdmin);

const VALID_STATUSES = ['Active', 'Inactive'];

function formatPlan(plan) {
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description || '',
    price: Number(plan.price),
    currency: plan.currency || 'INR',
    validityDuration: plan.validityDuration,
    durationDays: plan.durationDays || (plan.validityDuration ? plan.validityDuration * 30 : 30),
    billingPeriodUnit: plan.billingPeriodUnit || 'Month',
    status: plan.status,
    product: plan.product || 'COMMON',
    orderEasyPlanId: plan.orderEasyPlanId || null,
    features: ['Unlimited staff accounts', 'Full platform features', 'Complete access'],
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
  };
}

// ------------------------------------------------------------------------------
// 1. GET /api/subscriptions/plans/active
// Retrieve all active common plans eligible for assignment to any product
// ------------------------------------------------------------------------------
router.get('/plans/active', async (req, res, next) => {
  try {
    if (!prisma) {
      return res.status(503).json({
        success: false,
        error: 'Database connection is temporarily unavailable.',
        code: 'DATABASE_UNAVAILABLE',
      });
    }

    const activePlans = await withDbRetry((client) =>
      client.subscriptionPlan.findMany({
        where: { status: 'Active' },
        orderBy: { price: 'asc' },
      })
    );

    return res.status(200).json({
      success: true,
      data: activePlans.map(formatPlan),
    });
  } catch (err) {
    next(err);
  }
});

// ------------------------------------------------------------------------------
// 2. GET /api/subscriptions/plans
// List all common subscription plans with optional status filter
// ------------------------------------------------------------------------------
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
          code: 'DATABASE_UNAVAILABLE',
        });
      }

      const statusFilter = req.query.status;
      const whereClause = {};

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
        data: plans.map(formatPlan),
      });
    } catch (err) {
      next(err);
    }
  }
);

// ------------------------------------------------------------------------------
// 3. GET /api/subscriptions/plans/:id
// Retrieve single subscription plan details
// ------------------------------------------------------------------------------
router.get(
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

      const plan = await withDbRetry((client) =>
        client.subscriptionPlan.findUnique({
          where: { id: req.params.id },
        })
      );

      if (!plan) {
        return res.status(404).json({
          success: false,
          error: 'Subscription plan not found.',
          code: 'PLAN_NOT_FOUND',
        });
      }

      return res.status(200).json({
        success: true,
        data: formatPlan(plan),
      });
    } catch (err) {
      next(err);
    }
  }
);

// ------------------------------------------------------------------------------
// 4. POST /api/subscriptions/plans
// Create a new subscription plan in PostgreSQL
// ------------------------------------------------------------------------------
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
    body('validityDuration')
      .notEmpty()
      .withMessage('Validity Duration (months) is required.')
      .isInt({ min: 1 })
      .withMessage('Validity Duration must be a positive whole number of months (e.g. 1, 3, 6, 12).'),
    body('durationDays')
      .optional()
      .isInt({ min: 1, max: 3650 })
      .withMessage('Duration in Days must be between 1 and 3650 days.'),
    body('product')
      .optional()
      .isIn(['COMMON', 'ORDEREASY'])
      .withMessage("Product must be 'COMMON' or 'ORDEREASY'."),
    body('billingPeriodUnit')
      .optional()
      .customSanitizer(() => 'Month'),
    body('status')
      .optional()
      .isIn(VALID_STATUSES)
      .withMessage("Plan Status must be 'Active' or 'Inactive'."),
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      if (!prisma) {
        return res.status(503).json({
          success: false,
          error: 'Database connection is temporarily unavailable.',
          code: 'DATABASE_UNAVAILABLE',
        });
      }

      const {
        name,
        description,
        price,
        validityDuration,
        durationDays,
        status = 'Active',
      } = req.body;

      const numMonths = parseInt(validityDuration, 10);
      const numDays = durationDays ? parseInt(durationDays, 10) : (numMonths === 12 ? 365 : numMonths * 30);

      let downstreamPlanId = null;
      try {
        const billingCycle =
          numDays >= 360 ? 'YEARLY' : numDays >= 180 ? 'HALF_YEARLY' : numDays >= 90 ? 'QUARTERLY' : 'MONTHLY';
        const slug = `${name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${numDays}d`;
        const downstreamRes = await orderEasyService.createPlan({
          name: name.trim(),
          slug,
          billingCycle,
          durationDays: numDays,
          price: parseFloat(price).toFixed(2),
          description: description ? description.trim() : `Common subscription plan: ${name.trim()}`,
          isActive: status === 'Active',
        });
        downstreamPlanId = downstreamRes?.plan?.id || downstreamRes?.id || null;
      } catch (syncErr) {
        console.warn(`[OrderEasy Plan Downstream Sync Notice]: ${syncErr.message}. Plan created in Central Registry.`);
      }

      const newPlan = await withDbRetry((client) =>
        client.subscriptionPlan.create({
          data: {
            product: 'COMMON',
            name: name.trim(),
            description: description ? description.trim() : null,
            price: parseFloat(price),
            currency: 'INR',
            validityDuration: numMonths,
            durationDays: numDays,
            orderEasyPlanId: downstreamPlanId,
            billingPeriodUnit: 'Month',
            status: status === 'Inactive' ? 'Inactive' : 'Active',
          },
        })
      );

      // Audit log plan creation
      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'SUBSCRIPTION_PLAN_CREATE',
        details: { planId: newPlan.id, name: newPlan.name, product: newPlan.product, price: Number(newPlan.price), validityDuration: newPlan.validityDuration },
        req,
      });

      return res.status(201).json({
        success: true,
        message: `Subscription plan '${newPlan.name}' created successfully.`,
        data: formatPlan(newPlan),
      });
    } catch (err) {
      next(err);
    }
  }
);

// ------------------------------------------------------------------------------
// 5. PUT /api/subscriptions/plans/:id
// Update an existing subscription plan
// ------------------------------------------------------------------------------
router.put(
  '/plans/:id',
  [
    param('id').isUUID().withMessage('Invalid Plan ID format.'),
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
    body('validityDuration')
      .notEmpty()
      .withMessage('Validity Duration (months) is required.')
      .isInt({ min: 1 })
      .withMessage('Validity Duration must be a positive whole number of months (e.g. 1, 3, 6, 12).'),
    body('durationDays')
      .optional()
      .isInt({ min: 1, max: 3650 })
      .withMessage('Duration in Days must be between 1 and 3650 days.'),
    body('status')
      .optional()
      .isIn(VALID_STATUSES)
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

      const existing = await withDbRetry((client) =>
        client.subscriptionPlan.findUnique({
          where: { id: req.params.id },
        })
      );

      if (!existing) {
        return res.status(404).json({
          success: false,
          error: 'Subscription plan not found.',
          code: 'PLAN_NOT_FOUND',
        });
      }

      const {
        name,
        description,
        price,
        validityDuration,
        durationDays,
        status = existing.status,
      } = req.body;

      const numMonths = parseInt(validityDuration, 10);
      const numDays = durationDays ? parseInt(durationDays, 10) : (existing.durationDays || numMonths * 30);

      // Downstream sync for OrderEasy plan if mapped
      if (existing.product === 'ORDEREASY' && existing.orderEasyPlanId) {
        try {
          await orderEasyService.updatePlan(existing.orderEasyPlanId, {
            name: name.trim(),
            durationDays: numDays,
            price: parseFloat(price).toFixed(2),
            description: description || '',
            isActive: status === 'Active',
          });
        } catch (syncErr) {
          console.warn(`[OrderEasy Plan Downstream Sync Notice]: ${syncErr.message}`);
        }
      }

      const updated = await withDbRetry((client) =>
        client.subscriptionPlan.update({
          where: { id: req.params.id },
          data: {
            name: name.trim(),
            description: description !== undefined ? (description ? description.trim() : null) : existing.description,
            price: parseFloat(price),
            validityDuration: numMonths,
            durationDays: existing.product === 'ORDEREASY' ? numDays : existing.durationDays,
            billingPeriodUnit: 'Month',
            status: status === 'Inactive' ? 'Inactive' : 'Active',
          },
        })
      );

      // Audit log plan update
      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'SUBSCRIPTION_PLAN_UPDATE',
        details: { planId: updated.id, name: updated.name, price: Number(updated.price) },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Subscription plan '${updated.name}' updated successfully.`,
        data: formatPlan(updated),
      });
    } catch (err) {
      next(err);
    }
  }
);

// ------------------------------------------------------------------------------
// 6. PATCH /api/subscriptions/plans/:id/status
// Activate or deactivate a subscription plan
// ------------------------------------------------------------------------------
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

      if (!existing) {
        return res.status(404).json({
          success: false,
          error: 'Subscription plan not found.',
          code: 'PLAN_NOT_FOUND',
        });
      }

      let newStatus = req.body.status;
      if (!newStatus && typeof req.body.isActive === 'boolean') {
        newStatus = req.body.isActive ? 'Active' : 'Inactive';
      }

      if (!VALID_STATUSES.includes(newStatus)) {
        return res.status(400).json({
          success: false,
          error: "Plan status must be 'Active' or 'Inactive'.",
          code: 'INVALID_STATUS',
        });
      }

      const updated = await withDbRetry((client) =>
        client.subscriptionPlan.update({
          where: { id: req.params.id },
          data: { status: newStatus },
        })
      );

      // Audit log status toggle
      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'SUBSCRIPTION_PLAN_STATUS',
        details: { planId: updated.id, name: updated.name, status: updated.status },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Plan '${updated.name}' status set to ${updated.status}.`,
        data: formatPlan(updated),
      });
    } catch (err) {
      next(err);
    }
  }
);

// ------------------------------------------------------------------------------
// 7. DELETE /api/subscriptions/plans/:id
// Delete a plan from QMS database if not assigned to active subscriptions
// ------------------------------------------------------------------------------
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

      if (!existing) {
        return res.status(404).json({
          success: false,
          error: 'Subscription plan not found.',
          code: 'PLAN_NOT_FOUND',
        });
      }

      // Safeguard: Do not delete plans that are assigned to existing organizations
      if (existing._count?.organizations > 0) {
        return res.status(400).json({
          success: false,
          error: `Cannot delete plan '${existing.name}' because it is assigned to ${existing._count.organizations} organization(s). Set status to 'Inactive' instead.`,
          code: 'PLAN_IN_USE',
        });
      }

      await withDbRetry((client) =>
        client.subscriptionPlan.delete({
          where: { id: req.params.id },
        })
      );

      // Audit log plan deletion
      await logAdminActivity({
        adminId: req.admin?.id,
        action: 'SUBSCRIPTION_PLAN_DELETE',
        details: { planId: req.params.id, name: existing.name },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Subscription plan '${existing.name}' deleted successfully.`,
        data: { id: req.params.id, name: existing.name },
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
