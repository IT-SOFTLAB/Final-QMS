// ==============================================================================
// Central Organization Registry & Subscription Service — Final QMS
//
// Single source of truth for:
// - Central Organization Registry (MediScan & RedCarpet)
// - Subscription Lifecycle Management (Activation, Validity, Renewal, Expiration)
// - Distributed Provisioning Safety (2-Phase Status, Reconciliation, Idempotency)
// - Organization Lifecycle (Create, Update, Toggle Status, Details, Delete)
// - Genuine Database Dashboard Metrics from PostgreSQL (final_qms schema)
// ==============================================================================

const { prisma, withDbRetry } = require('../config/prisma');
const mediscanService = require('./mediscanService');
const redcarpetService = require('./redcarpetService');
const orderEasyService = require('./orderEasyService');
const { calculateSubscriptionEndDate } = require('../utils/subscriptionCalculator');

class OrganizationService {
  /**
   * Normalize telephone numbers to E.164 with +91 default for India
   */
  normalizePhoneNumber(phone) {
    if (!phone) return '';
    const trimmed = String(phone).trim();
    const hasPlus = trimmed.startsWith('+');
    const digitsOnly = trimmed.replace(/\D/g, '');

    if (!digitsOnly || digitsOnly.length < 10) {
      return '';
    }

    if (hasPlus) {
      return `+${digitsOnly}`;
    }

    // Standard 10-digit Indian phone
    if (digitsOnly.length === 10) {
      return `+91${digitsOnly}`;
    }

    // 12-digit Indian phone with country code (91...)
    if (digitsOnly.length === 12 && digitsOnly.startsWith('91')) {
      return `+${digitsOnly}`;
    }

    return `+${digitsOnly}`;
  }

  /**
   * Provision a new organization in Final QMS and downstream product.
   */
  async createOrganization(data) {
    if (!prisma) {
      throw new Error('Database connection is temporarily unavailable.');
    }

    const {
      product: rawProduct,
      name,
      doctorName,
      title,
      businessName,
      email,
      orgEmail,
      slug,
      doctorWebName,
      phone,
      contactPhone,
      planId,
      businessType = 'individual',
      orgType = 'HOSPITAL',
      description = '',
      password,
      adminPassword,
      city = '',
      address = '',
    } = data;

    const resolvedPassword = password || adminPassword || '';

    const product = (rawProduct || '').toUpperCase();
    if (!['MEDISCAN', 'REDCARPET', 'ORDEREASY'].includes(product)) {
      throw new Error("Invalid product. Must be 'MEDISCAN', 'REDCARPET', or 'ORDEREASY'.");
    }

    const resolvedName = (name || doctorName || title || businessName || '').trim();
    if (!resolvedName) {
      throw new Error('Doctor / Administrator / Business Name is required.');
    }

    const resolvedEmail = (email || orgEmail || '').trim().toLowerCase();
    if (!resolvedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)) {
      throw new Error('A valid organization email address is required.');
    }

    const resolvedSlug = (slug || doctorWebName || '').toLowerCase().trim();
    if (!resolvedSlug || resolvedSlug.length < 4) {
      throw new Error('Web Name / Slug is required and must be at least 4 characters.');
    }
    if (!/^[a-z0-9-]+$/.test(resolvedSlug)) {
      throw new Error('Web Name / Slug must contain only lowercase letters, numbers, and hyphens.');
    }

    const resolvedPhone = this.normalizePhoneNumber(phone || contactPhone);
    if (!resolvedPhone) {
      const err = new Error('A valid contact phone number with at least 10 digits is required (e.g. +91 9876543210).');
      err.statusCode = 400;
      err.code = 'VALIDATION_ERROR';
      throw err;
    }

    if (!planId) {
      throw new Error('A valid subscription plan must be selected.');
    }

    // 1. Fetch and validate Subscription Plan from single source of truth
    const plan = await withDbRetry((client) =>
      client.subscriptionPlan.findUnique({
        where: { id: planId },
      })
    );

    if (!plan) {
      const err = new Error('Selected subscription plan not found.');
      err.statusCode = 404;
      throw err;
    }

    if (plan.status !== 'Active') {
      const err = new Error(`The plan '${plan.name}' is inactive and cannot be assigned to new organizations.`);
      err.statusCode = 400;
      throw err;
    }

    // 2. Check existing record in Final QMS registry (Idempotency & Retry detection)
    const existingOrg = await withDbRetry((client) =>
      client.organization.findUnique({
        where: {
          product_slug: {
            product,
            slug: resolvedSlug,
          },
        },
        include: {
          subscriptions: {
            where: { status: 'ACTIVE' },
            take: 1,
          },
        },
      })
    );

    if (existingOrg && existingOrg.provisioningStatus === 'ACTIVE') {
      const err = new Error(
        `An active organization with slug '${resolvedSlug}' already exists in ${product === 'MEDISCAN' ? 'MediScan' : product === 'ORDEREASY' ? 'OrderEasy' : 'RedCarpet'}.`
      );
      err.statusCode = 409;
      err.code = 'DUPLICATE_ENTITY';
      throw err;
    }

    // 3. Calculate subscription validity automatically from assigned plan
    const startDate = new Date();
    let endDate;
    if (plan.durationDays && plan.durationDays > 0) {
      endDate = new Date(startDate.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
    } else {
      endDate = calculateSubscriptionEndDate(startDate, plan.validityDuration, plan.billingPeriodUnit);
    }

    // 4. Pre-register / Transition to 'PENDING' in Final QMS registry
    let centralOrg;
    if (existingOrg) {
      centralOrg = await withDbRetry((client) =>
        client.organization.update({
          where: { id: existingOrg.id },
          data: {
            name: resolvedName,
            email: resolvedEmail,
            phone: resolvedPhone,
            businessType,
            orgType,
            description: description || null,
            currentPlanId: plan.id,
            subscriptionStartDate: startDate,
            subscriptionEndDate: endDate,
            provisioningStatus: 'PENDING',
            provisioningError: null,
            status: 'ACTIVE',
          },
        })
      );
    } else {
      centralOrg = await withDbRetry((client) =>
        client.organization.create({
          data: {
            product,
            name: resolvedName,
            email: resolvedEmail,
            slug: resolvedSlug,
            phone: resolvedPhone,
            businessType,
            orgType,
            description: description || null,
            currentPlanId: plan.id,
            subscriptionStartDate: startDate,
            subscriptionEndDate: endDate,
            provisioningStatus: 'PENDING',
            status: 'ACTIVE',
          },
        })
      );
    }

    // 5. Dispatch Downstream Product Provisioning (OUTSIDE database transactions)
    let remoteOrgId = null;
    let downstreamResponse = null;

    try {
      if (product === 'MEDISCAN') {
        if (!resolvedPassword || resolvedPassword.length < 6) {
          const err = new Error('Admin Password is required for MediScan organization creation (minimum 6 characters).');
          err.statusCode = 400;
          err.code = 'VALIDATION_ERROR';
          throw err;
        }

        const downstreamPayload = {
          doctorName: resolvedName,
          orgEmail: resolvedEmail,
          adminPassword: resolvedPassword,
          doctorWebName: resolvedSlug,
          phone: resolvedPhone,
          description: description.slice(0, 20),
          orgType: orgType === 'OTHER' ? 'OTHER' : 'HOSPITAL',
          businessType: businessType || 'individual',
          plan: plan.name,
          planId: plan.mediscanPlanId || undefined,
          serviceStartDate: startDate.toISOString(),
          serviceEndDate: endDate.toISOString(),
          userLimit: 0, // Unlimited
          enabled: true,
        };

        downstreamResponse = await mediscanService.createOrganization(downstreamPayload);
        remoteOrgId = downstreamResponse?.id || downstreamResponse?.doctorWebName || resolvedSlug;
      } else if (product === 'REDCARPET') {
        if (!resolvedPassword || resolvedPassword.length < 6) {
          throw new Error('Admin Password is required for RedCarpet business onboarding (minimum 6 characters).');
        }

        const downstreamPayload = {
          title: resolvedName,
          businessName: resolvedName,
          email: resolvedEmail,
          password: resolvedPassword,
          contactPhone: resolvedPhone,
          phone: resolvedPhone,
          city: city.trim(),
          address: address.trim(),
          description: description.trim(),
          subscriptionStatus: 'active',
          plan: {
            name: plan.name,
            tier: plan.price >= 8000 ? 'enterprise' : plan.price >= 2500 ? 'growth' : 'starter',
            maxStores: 9999, // Unlimited stores per requirements
            status: 'active',
            expiresAt: endDate.toISOString(),
          },
        };

        downstreamResponse = await redcarpetService.onboardBusiness(downstreamPayload);
        remoteOrgId = downstreamResponse?.business?.id || downstreamResponse?._id || downstreamResponse?.id || null;
      } else if (product === 'ORDEREASY') {
        const resolvedOrderEasyPlanId = await this.resolveOrderEasyPlanId(plan);

        const downstreamPayload = {
          businessName: resolvedName,
          phone: resolvedPhone,
          ownerName: data.ownerName || resolvedName,
          username: data.username ? String(data.username).trim() : undefined,
          password: resolvedPassword || undefined,
          email: resolvedEmail || undefined,
          plan: plan.name,
          planId: resolvedOrderEasyPlanId || undefined,
          outletName: data.outletName || undefined,
          openingTime: data.openingTime || '09:00 AM',
          closingTime: data.closingTime || '11:00 PM',
          description: description || 'Delicious food and fast service',
          image: data.image || undefined,
        };

        downstreamResponse = await orderEasyService.onboardBusiness(downstreamPayload);
        remoteOrgId =
          downstreamResponse?.data?.franchise?.id ||
          downstreamResponse?.franchise?.id ||
          downstreamResponse?.id ||
          resolvedSlug;
      }
    } catch (downstreamErr) {
      // 5b. Reconciliation check: If downstream timed out on previous try but already created the entity
      const isConflictOrDuplicate =
        downstreamErr.statusCode === 409 ||
        (downstreamErr.message && downstreamErr.message.toLowerCase().includes('already exists')) ||
        (downstreamErr.message && downstreamErr.message.toLowerCase().includes('already registered')) ||
        (downstreamErr.message && downstreamErr.message.toLowerCase().includes('already onboarded'));

      if (isConflictOrDuplicate) {
        try {
          if (product === 'MEDISCAN') {
            const existingRemote = await mediscanService.getOrganizationByName(resolvedSlug);
            if (existingRemote && (existingRemote.id || existingRemote.doctorWebName)) {
              remoteOrgId = existingRemote.id || resolvedSlug;
              downstreamResponse = existingRemote;
            }
          } else if (product === 'REDCARPET') {
            const shopsRes = await redcarpetService.getShops({ search: resolvedSlug });
            const matchedShop = (shopsRes?.organizations || []).find(
              (s) =>
                (s.email && s.email.toLowerCase() === resolvedEmail) ||
                (s.title && s.title.toLowerCase() === resolvedName.toLowerCase()) ||
                (s.id && String(s.id).toLowerCase() === resolvedSlug)
            );
            if (matchedShop && matchedShop.id) {
              remoteOrgId = matchedShop.id;
              downstreamResponse = matchedShop;
            }
          } else if (product === 'ORDEREASY') {
            const bizRes = await orderEasyService.getBusinesses();
            const matchedBiz = (bizRes?.businesses || []).find(
              (b) =>
                (b.phone && b.phone === resolvedPhone) ||
                (b.name && b.name.toLowerCase() === resolvedName.toLowerCase())
            );
            if (matchedBiz && matchedBiz.id) {
              remoteOrgId = matchedBiz.id;
              downstreamResponse = matchedBiz;
            }
          }
        } catch (reconErr) {
          // If remote inspection also fails, continue to mark as FAILED
        }
      }

      if (!remoteOrgId) {
        let errorMsg = downstreamErr.message || 'Downstream provisioning failed';
        if (
          downstreamErr.cause?.code === 'ECONNREFUSED' ||
          errorMsg.includes('fetch failed') ||
          errorMsg.includes('ECONNREFUSED')
        ) {
          const targetUrl = product === 'MEDISCAN' ? mediscanService.getBaseUrl() : product === 'ORDEREASY' ? orderEasyService.getBaseUrl() : redcarpetService.getBaseUrl();
          errorMsg = `Connection refused / host unreachable at ${targetUrl}. Please ensure the ${product} backend is running.`;
        }

        await withDbRetry((client) =>
          client.organization.update({
            where: { id: centralOrg.id },
            data: {
              provisioningStatus: 'FAILED',
              provisioningError: errorMsg,
              status: 'INACTIVE',
            },
          })
        ).catch(() => { });

        const errorToThrow = new Error(
          `Downstream provisioning failed for ${product}: ${errorMsg}`
        );
        errorToThrow.statusCode = downstreamErr.statusCode || 502;
        errorToThrow.code = downstreamErr.code || 'PROVISIONING_FAILED';
        errorToThrow.details = downstreamErr.details;
        throw errorToThrow;
      }
    }

    // 6. Complete Registration & Commit Initial Subscription in Final QMS
    // Short database transaction limited strictly to final state transition and subscription record creation.
    // Configured with explicit maxWait and timeout for resilient remote serverless PostgreSQL latency.
    let completedOrg;
    try {
      completedOrg = await withDbRetry(
        (client) =>
          client.$transaction(
            async (tx) => {
              const org = await tx.organization.update({
                where: { id: centralOrg.id },
                data: {
                  provisioningStatus: 'ACTIVE',
                  provisioningError: null,
                  remoteOrgId: remoteOrgId ? String(remoteOrgId) : null,
                  status: 'ACTIVE',
                },
              });

              // Reuse existing subscription if created on a prior attempt, otherwise create new
              let initialSub = existingOrg?.subscriptions?.[0] || null;

              if (!initialSub) {
                initialSub = await tx.subscription.create({
                  data: {
                    organizationId: org.id,
                    planId: plan.id,
                    startDate,
                    endDate,
                    status: 'ACTIVE',
                    pricePaid: plan.price,
                    currency: plan.currency || 'INR',
                    billingPeriodUnit: plan.billingPeriodUnit || 'Month',
                    validityDuration: plan.validityDuration,
                    renewalCount: 0,
                    notes: 'Initial subscription assignment upon organization provisioning.',
                  },
                });
              }

              return {
                ...org,
                currentSubscription: initialSub,
                plan,
              };
            },
            {
              maxWait: 10000, // Maximum time (10s) to wait for a connection from pool
              timeout: 20000, // Interactive transaction timeout (20s) for remote serverless latency
            }
          ),
        2,
        600
      );
    } catch (txErr) {
      console.error(`[Provisioning Commit Error]: Failed to commit active status and subscription for ${product} org ${centralOrg.id}:`, txErr);

      await withDbRetry((client) =>
        client.organization.update({
          where: { id: centralOrg.id },
          data: {
            provisioningStatus: 'FAILED',
            provisioningError: `Downstream entity created in ${product} (ID: ${remoteOrgId || 'N/A'}), but central subscription commit failed: ${txErr.message}`,
            remoteOrgId: remoteOrgId ? String(remoteOrgId) : null,
          },
        })
      ).catch(() => { });

      const commitError = new Error(
        `Downstream organization created successfully in ${product}, but central registration commit failed: ${txErr.message}. Please retry to complete registration.`
      );
      commitError.statusCode = 500;
      commitError.code = 'CENTRAL_COMMIT_FAILED';
      commitError.remoteOrgId = remoteOrgId;
      throw commitError;
    }

    return {
      organization: completedOrg,
      downstream: downstreamResponse,
    };
  }

  /**
   * Update Organization Details across both Final QMS and Downstream Product
   * Preserves immutable slug.
   */
  async updateOrganization(product, slug, updateData) {
    if (!prisma) {
      throw new Error('Database connection is temporarily unavailable.');
    }

    const prod = product.toUpperCase();
    const cleanSlug = slug.toLowerCase().trim();

    const {
      name,
      doctorName,
      title,
      businessName,
      email,
      orgEmail,
      phone,
      businessType,
      orgType,
      description,
      planId,
      adminPassword,
      password,
    } = updateData;

    const resolvedPassword = adminPassword || password;
    if (resolvedPassword && String(resolvedPassword).length < 6) {
      const err = new Error('Admin Password must be at least 6 characters.');
      err.statusCode = 400;
      err.code = 'VALIDATION_ERROR';
      throw err;
    }

    const resolvedName = (name || doctorName || title || businessName || '').trim();
    const resolvedEmail = (email || orgEmail || '').trim().toLowerCase();
    const resolvedPhone = phone ? this.normalizePhoneNumber(phone) : undefined;

    // 1. If plan is explicitly changed, fetch plan and recalculate expiry
    let targetPlan = null;
    let newEndDate = null;

    // Lookup Central Registry
    let existing = await withDbRetry((client) =>
      client.organization.findUnique({
        where: {
          product_slug: {
            product: prod,
            slug: cleanSlug,
          },
        },
      })
    );

    if (!existing) {
      existing = await withDbRetry((client) =>
        client.organization.findFirst({
          where: {
            product: prod,
            OR: [{ id: cleanSlug }, { remoteOrgId: cleanSlug }],
          },
        })
      );
    }

    if (planId && (!existing || planId !== existing.currentPlanId)) {
      targetPlan = await withDbRetry((client) =>
        client.subscriptionPlan.findUnique({
          where: { id: planId },
        })
      );
      if (targetPlan) {
        newEndDate = calculateSubscriptionEndDate(new Date(), targetPlan.validityDuration, targetPlan.billingPeriodUnit);
      }
    }

    const downstreamTargetId = prod === 'MEDISCAN'
      ? (existing?.slug || cleanSlug)
      : (existing?.remoteOrgId || cleanSlug);

    // 2. Dispatch update to downstream product
    let downstreamResult = null;
    if (prod === 'MEDISCAN') {
      const downstreamPayload = {
        ...(resolvedName ? { doctorName: resolvedName } : {}),
        ...(resolvedEmail ? { orgEmail: resolvedEmail } : {}),
        ...(resolvedPhone ? { phone: resolvedPhone } : {}),
        ...(resolvedPassword ? { adminPassword: String(resolvedPassword) } : {}),
        ...(description !== undefined ? { description: description.slice(0, 20) } : {}),
        ...(orgType ? { orgType } : {}),
        ...(businessType ? { businessType } : {}),
        ...(targetPlan ? { plan: targetPlan.name, planId: targetPlan.mediscanPlanId || undefined } : {}),
        ...(newEndDate ? { serviceEndDate: newEndDate.toISOString() } : {}),
      };

      try {
        downstreamResult = await mediscanService.updateOrganization(downstreamTargetId, downstreamPayload);
      } catch (err) {
        console.error(`[MediScan Downstream Update Error]: ${err.message}`);
        const isNotFound = err.statusCode === 404;
        if (!isNotFound || resolvedPassword) {
          if (!err.statusCode) {
            err.statusCode = 502;
          }
          throw err;
        }
      }
    } else if (prod === 'REDCARPET') {
      try {
        downstreamResult = await redcarpetService.updateShop(downstreamTargetId, {
          title: resolvedName,
          email: resolvedEmail,
          contactPhone: resolvedPhone,
          description,
        });
      } catch (err) {
        console.warn(`[RedCarpet Downstream Update Warning]: ${err.message}`);
      }
    }

    // 3. Update Final QMS Central Registry
    if (existing) {
      const updated = await withDbRetry((client) =>
        client.organization.update({
          where: { id: existing.id },
          data: {
            ...(resolvedName ? { name: resolvedName } : {}),
            ...(resolvedEmail ? { email: resolvedEmail } : {}),
            ...(resolvedPhone ? { phone: resolvedPhone } : {}),
            ...(businessType ? { businessType } : {}),
            ...(orgType ? { orgType } : {}),
            ...(description !== undefined ? { description } : {}),
            ...(targetPlan ? { currentPlanId: targetPlan.id, subscriptionEndDate: newEndDate } : {}),
          },
          include: { plan: true },
        })
      );

      return {
        organization: updated,
        downstream: downstreamResult,
      };
    }

    return {
      slug: cleanSlug,
      downstream: downstreamResult,
    };
  }

  /**
   * Activate or Deactivate an Organization
   * Synchronizes status across both Final QMS and Downstream Product
   */
  async toggleOrganizationStatus(product, slug, enabledOrStatus) {
    if (!prisma) {
      throw new Error('Database connection is temporarily unavailable.');
    }

    const prod = product.toUpperCase();
    const cleanSlug = slug.toLowerCase().trim();

    // Determine boolean isEnabled
    let isEnabled = true;
    if (typeof enabledOrStatus === 'boolean') {
      isEnabled = enabledOrStatus;
    } else if (typeof enabledOrStatus === 'object' && enabledOrStatus !== null) {
      if (typeof enabledOrStatus.enabled === 'boolean') {
        isEnabled = enabledOrStatus.enabled;
      } else if (typeof enabledOrStatus.status === 'string') {
        isEnabled = enabledOrStatus.status.toUpperCase() === 'ACTIVE';
      }
    } else if (typeof enabledOrStatus === 'string') {
      isEnabled = enabledOrStatus.toUpperCase() === 'ACTIVE';
    }

    const statusString = isEnabled ? 'ACTIVE' : 'INACTIVE';

    let existing = await withDbRetry((client) =>
      client.organization.findUnique({
        where: {
          product_slug: {
            product: prod,
            slug: cleanSlug,
          },
        },
      })
    );

    if (!existing) {
      existing = await withDbRetry((client) =>
        client.organization.findFirst({
          where: {
            product: prod,
            OR: [{ id: cleanSlug }, { remoteOrgId: cleanSlug }],
          },
        })
      );
    }

    const downstreamTargetId = prod === 'MEDISCAN'
      ? (existing?.slug || cleanSlug)
      : (existing?.remoteOrgId || cleanSlug);

    // 1. Update Downstream Product
    let downstreamResult = null;
    if (prod === 'MEDISCAN') {
      try {
        downstreamResult = await mediscanService.updateOrganizationStatus(downstreamTargetId, isEnabled);
      } catch (err) {
        const isConfirmedMissingOrg =
          err.statusCode === 404 &&
          typeof err.details?.error === 'string' &&
          err.details.error.toLowerCase().includes('organization not found');

        console.warn(`[MediScan Downstream Status Toggle Warning]: ${err.message}`);
        if (!isConfirmedMissingOrg) {
          throw err;
        }
      }
    } else if (prod === 'REDCARPET') {
      try {
        downstreamResult = await redcarpetService.updateShopSubscription(downstreamTargetId, {
          subscriptionStatus: isEnabled ? 'active' : 'inactive',
        });
      } catch (err) {
        console.warn(`[RedCarpet Downstream Status Toggle Warning]: ${err.message}`);
      }
    }

    // 2. Update Central Registry
    if (existing) {
      const updated = await withDbRetry((client) =>
        client.organization.update({
          where: { id: existing.id },
          data: { status: statusString },
        })
      );
      return {
        id: updated.id,
        slug: cleanSlug,
        status: statusString,
        enabled: isEnabled,
        downstream: downstreamResult,
      };
    }

    return {
      slug: cleanSlug,
      status: statusString,
      enabled: isEnabled,
      downstream: downstreamResult,
    };
  }

  /**
   * Renew an existing organization's subscription using an active plan.
   * Includes idempotency protection against rapid repeated clicks.
   */
  async renewSubscription(orgIdOrSlug, planId, adminId) {
    if (!prisma) {
      throw new Error('Database connection is temporarily unavailable.');
    }

    // Lookup by UUID, slug, or downstream remoteOrgId
    let org = await withDbRetry((client) =>
      client.organization.findFirst({
        where: {
          OR: [
            { id: orgIdOrSlug },
            { slug: orgIdOrSlug },
            { remoteOrgId: orgIdOrSlug },
          ],
        },
        include: {
          plan: true,
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      })
    );

    if (!org) {
      const err = new Error('Organization not found in Central Registry.');
      err.statusCode = 404;
      throw err;
    }

    const plan = await withDbRetry((client) =>
      client.subscriptionPlan.findUnique({
        where: { id: planId },
      })
    );

    if (!plan) {
      const err = new Error('Selected subscription plan not found.');
      err.statusCode = 404;
      throw err;
    }

    if (plan.status !== 'Active') {
      const err = new Error(`Plan '${plan.name}' is inactive and cannot be assigned.`);
      err.statusCode = 400;
      throw err;
    }

    // Idempotency guard: prevent duplicate renewal if identical renewal was completed within last 60 seconds
    const latestSub = org.subscriptions?.[0];
    if (latestSub && latestSub.planId === plan.id && latestSub.status === 'ACTIVE') {
      const msSinceLast = Date.now() - new Date(latestSub.createdAt).getTime();
      if (msSinceLast < 60000) {
        return {
          org,
          subscription: latestSub,
          notice: 'Duplicate renewal request ignored (completed within last 60s).',
        };
      }
    }

    const now = new Date();
    const baseDate = org.subscriptionEndDate > now ? new Date(org.subscriptionEndDate) : now;
    let newEndDate;
    if (plan.durationDays && plan.durationDays > 0) {
      newEndDate = new Date(baseDate.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
    } else {
      newEndDate = calculateSubscriptionEndDate(baseDate, plan.validityDuration, plan.billingPeriodUnit);
    }

    // Update downstream product
    if (org.product === 'MEDISCAN') {
      try {
        await mediscanService.updateOrganization(org.slug, {
          plan: plan.name,
          planId: plan.mediscanPlanId || undefined,
          serviceEndDate: newEndDate.toISOString(),
          enabled: true,
        });
      } catch (err) {
        console.warn(`[MediScan Renewal Sync Warning]: ${err.message}`);
      }
    } else if (org.product === 'REDCARPET' && org.remoteOrgId) {
      try {
        await redcarpetService.updateShopSubscription(org.remoteOrgId, {
          subscriptionStatus: 'active',
          plan: {
            name: plan.name,
            tier: plan.price >= 8000 ? 'enterprise' : plan.price >= 2500 ? 'growth' : 'starter',
            maxStores: 9999,
            status: 'active',
            expiresAt: newEndDate.toISOString(),
          },
        });
      } catch (err) {
        console.warn(`[RedCarpet Renewal Sync Warning]: ${err.message}`);
      }
    } else if (org.product === 'ORDEREASY') {
      try {
        const resolvedOrderEasyPlanId = await this.resolveOrderEasyPlanId(plan);
        await orderEasyService.renewPlan({
          franchiseId: org.remoteOrgId || org.slug,
          plan: plan.name,
          planId: resolvedOrderEasyPlanId || undefined,
          days: plan.durationDays || (plan.validityDuration ? plan.validityDuration * 30 : 30),
        });
      } catch (err) {
        console.warn(`[OrderEasy Renewal Sync Warning]: ${err.message}`);
      }
    }

    // Persist renewal in Central Database
    const updated = await withDbRetry((client) =>
      client.$transaction(
        async (tx) => {
          await tx.subscription.updateMany({
            where: {
              organizationId: org.id,
              status: 'ACTIVE',
            },
            data: {
              status: 'RENEWED',
            },
          });

          const previousSubCount = await tx.subscription.count({
            where: { organizationId: org.id },
          });

          const newSub = await tx.subscription.create({
            data: {
              organizationId: org.id,
              planId: plan.id,
              startDate: baseDate,
              endDate: newEndDate,
              status: 'ACTIVE',
              pricePaid: plan.price,
              currency: plan.currency || 'INR',
              billingPeriodUnit: plan.billingPeriodUnit || 'Month',
              validityDuration: plan.validityDuration,
              renewalCount: previousSubCount,
              notes: `Renewed with plan ${plan.name} by Super Admin.`,
            },
          });

          const updatedOrg = await tx.organization.update({
            where: { id: org.id },
            data: {
              currentPlanId: plan.id,
              subscriptionEndDate: newEndDate,
              status: 'ACTIVE',
            },
            include: {
              plan: true,
            },
          });

          return { org: updatedOrg, subscription: newSub };
        },
        {
          maxWait: 10000,
          timeout: 20000,
        }
      )
    );

    return updated;
  }

  /**
   * Authoritative Organization Details (Combined Central + Live Product)
   */
  /**
   * Authoritative Organization Details (Combined Central + Live Product)
   */
  async getOrganizationDetails(product, slug) {
    if (!prisma) {
      throw new Error('Database connection is temporarily unavailable.');
    }

    const prod = product.toUpperCase();
    const cleanSlug = slug.toLowerCase().trim();

    // 1. Central Registry lookup (by slug, id, or remoteOrgId)
    let centralOrg = await withDbRetry((client) =>
      client.organization.findUnique({
        where: {
          product_slug: {
            product: prod,
            slug: cleanSlug,
          },
        },
        include: {
          plan: true,
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            take: 5,
          },
        },
      })
    );

    if (!centralOrg) {
      centralOrg = await withDbRetry((client) =>
        client.organization.findFirst({
          where: {
            product: prod,
            OR: [{ id: cleanSlug }, { remoteOrgId: cleanSlug }],
          },
          include: {
            plan: true,
            subscriptions: {
              orderBy: { createdAt: 'desc' },
              take: 5,
            },
          },
        })
      );
    }

    // 2. Live details lookup from downstream product
    let remoteData = null;
    let liveSubscription = null;
    if (prod === 'MEDISCAN') {
      try {
        remoteData = await mediscanService.getOrganizationByName(cleanSlug);
      } catch (e) { }
      try {
        liveSubscription = await mediscanService.getOrganizationSubscription(cleanSlug);
      } catch (e) { }
    } else if (prod === 'REDCARPET') {
      try {
        const targetId = centralOrg?.remoteOrgId || cleanSlug;
        remoteData = await redcarpetService.getShopById(targetId);
      } catch (e) { }
    } else if (prod === 'ORDEREASY') {
      try {
        const bizListRes = await orderEasyService.getBusinesses();
        const businesses = bizListRes?.businesses || [];
        remoteData = businesses.find(
          (b) =>
            (b.id && String(b.id).toLowerCase() === cleanSlug) ||
            (b.name && b.name.toLowerCase() === cleanSlug) ||
            (centralOrg?.remoteOrgId && String(b.id).toLowerCase() === centralOrg.remoteOrgId.toLowerCase())
        );
      } catch (e) { }
    }

    if (!centralOrg && !remoteData) {
      const err = new Error(`Organization '${cleanSlug}' not found.`);
      err.statusCode = 404;
      throw err;
    }

    const now = new Date();
    const subEndDate =
      centralOrg?.subscriptionEndDate ||
      (remoteData?.serviceEndDate ? new Date(remoteData.serviceEndDate) : null) ||
      (remoteData?.expiresAt ? new Date(remoteData.expiresAt) : null);
    const isExpired = subEndDate ? subEndDate < now : false;

    if (prod === 'REDCARPET') {
      const rawStatus = (remoteData?.subscriptionStatus || remoteData?.status || 'ACTIVE').toUpperCase();
      const isEnabled = rawStatus === 'ACTIVE' || rawStatus === 'TRIAL';
      return {
        id: centralOrg?.id || remoteData?.id || cleanSlug,
        product: prod,
        slug: centralOrg?.slug || cleanSlug,
        name: centralOrg?.name || remoteData?.title || remoteData?.businessName || cleanSlug,
        title: centralOrg?.name || remoteData?.title || remoteData?.businessName || cleanSlug,
        businessName: centralOrg?.name || remoteData?.title || remoteData?.businessName || cleanSlug,
        email: centralOrg?.email || remoteData?.email || '',
        phone: centralOrg?.phone || remoteData?.contactPhone || remoteData?.phone || '',
        contactPhone: centralOrg?.phone || remoteData?.contactPhone || remoteData?.phone || '',
        city: remoteData?.city || '',
        address: remoteData?.address || '',
        description: centralOrg?.description || remoteData?.description || '',
        status: isExpired ? 'EXPIRED' : (centralOrg?.status || rawStatus),
        subscriptionStatus: isExpired ? 'EXPIRED' : (centralOrg?.status || rawStatus),
        enabled: isEnabled,
        provisioningStatus: centralOrg?.provisioningStatus || 'ACTIVE',
        remoteOrgId: centralOrg?.remoteOrgId || remoteData?.id || null,
        plan: centralOrg?.plan || remoteData?.plan || {
          name: remoteData?.planName || 'Standard Plan',
          tier: remoteData?.subscriptionTier || 'STARTER',
        },
        planName: centralOrg?.plan?.name || remoteData?.planName || 'Standard Plan',
        planId: centralOrg?.currentPlanId || null,
        subscriptionStartDate: centralOrg?.subscriptionStartDate || remoteData?.createdAt || null,
        subscriptionEndDate: centralOrg?.subscriptionEndDate || (remoteData?.expiresAt ? new Date(remoteData.expiresAt) : null),
        expiresAt: centralOrg?.subscriptionEndDate || remoteData?.expiresAt || null,
        validUntil: subEndDate ? new Date(subEndDate).toLocaleDateString() : (remoteData?.validUntil || 'Active'),
        isExpired,
        recentSubscriptions: centralOrg?.subscriptions || [],
        role: remoteData?.role || 'business',
        menuItems: remoteData?.menuItems || [],
        createdAt: centralOrg?.createdAt || remoteData?.createdAt || null,
      };
    }

    if (prod === 'ORDEREASY') {
      return {
        id: centralOrg?.id || remoteData?.id || cleanSlug,
        remoteOrgId: remoteData?.id || centralOrg?.remoteOrgId || null,
        product: prod,
        slug: centralOrg?.slug || cleanSlug,
        name: centralOrg?.name || remoteData?.name || cleanSlug,
        businessName: centralOrg?.name || remoteData?.name || cleanSlug,
        ownerName: remoteData?.adminUser?.name || centralOrg?.name || 'Administrator',
        email: centralOrg?.email || remoteData?.adminUser?.email || '',
        phone: centralOrg?.phone || remoteData?.phone || '',
        description: centralOrg?.description || '',
        status: isExpired ? 'EXPIRED' : (centralOrg?.status || 'ACTIVE'),
        subscriptionStatus: isExpired ? 'EXPIRED' : (centralOrg?.status || 'ACTIVE'),
        enabled: (centralOrg?.status === 'ACTIVE' || !isExpired),
        plan: centralOrg?.plan || {
          name: remoteData?.plan?.name || 'Standard Plan',
          price: remoteData?.plan?.price || 0,
        },
        planName: centralOrg?.plan?.name || remoteData?.plan?.name || 'Standard Plan',
        planId: centralOrg?.currentPlanId || remoteData?.planId || null,
        subscriptionStartDate: centralOrg?.subscriptionStartDate || null,
        subscriptionEndDate: subEndDate,
        expireAt: subEndDate,
        daysRemaining: remoteData?.daysRemaining !== undefined ? remoteData.daysRemaining : 0,
        isExpired,
        outletsCount: remoteData?.outletsCount || (Array.isArray(remoteData?.outlets) ? remoteData.outlets.length : 1),
        outlets: remoteData?.outlets || [],
        adminUser: remoteData?.adminUser || null,
        isLocked: remoteData?.adminUser?.isLocked || false,
        recentSubscriptions: centralOrg?.subscriptions || [],
        createdAt: centralOrg?.createdAt || null,
      };
    }

    return {
      id: centralOrg?.id || remoteData?.id || cleanSlug,
      product: prod,
      doctorWebName: cleanSlug,
      slug: cleanSlug,
      name: centralOrg?.name || remoteData?.name || remoteData?.doctorName || cleanSlug,
      doctorName: centralOrg?.name || remoteData?.name || remoteData?.doctorName || cleanSlug,
      email: centralOrg?.email || remoteData?.orgEmail || remoteData?.email || '',
      orgEmail: centralOrg?.email || remoteData?.orgEmail || remoteData?.email || '',
      phone: centralOrg?.phone || remoteData?.phone || '',
      orgType: centralOrg?.orgType || remoteData?.orgType || 'HOSPITAL',
      businessType: centralOrg?.businessType || remoteData?.businessType || 'individual',
      description: centralOrg?.description || remoteData?.description || '',
      status: isExpired ? 'EXPIRED' : (centralOrg?.status || (remoteData?.enabled ? 'ACTIVE' : 'INACTIVE')),
      enabled: remoteData?.enabled !== undefined ? remoteData.enabled : centralOrg?.status === 'ACTIVE',
      provisioningStatus: centralOrg?.provisioningStatus || 'ACTIVE',
      remoteOrgId: centralOrg?.remoteOrgId || remoteData?.id || null,
      plan: centralOrg?.plan || {
        name: remoteData?.plan || 'Standard Medical',
        price: remoteData?.planPrice || 0,
      },
      planName: centralOrg?.plan?.name || remoteData?.plan || 'Standard Medical',
      planId: centralOrg?.currentPlanId || remoteData?.planId || null,
      subscriptionStartDate: centralOrg?.subscriptionStartDate || remoteData?.serviceStartDate || null,
      subscriptionEndDate: centralOrg?.subscriptionEndDate || remoteData?.serviceEndDate || null,
      serviceStartDate: centralOrg?.subscriptionStartDate || remoteData?.serviceStartDate || null,
      serviceEndDate: centralOrg?.subscriptionEndDate || remoteData?.serviceEndDate || null,
      validUntil: subEndDate ? new Date(subEndDate).toLocaleDateString() : 'Active',
      isExpired,
      recentSubscriptions: centralOrg?.subscriptions || [],
      liveSubscription,
      createdAt: centralOrg?.createdAt || remoteData?.createdAt || null,
    };
  }

  /**
   * Delete Organization from both downstream product and Central Registry
   */
  async deleteOrganization(product, slugOrId) {
    if (!prisma) {
      throw new Error('Database connection is temporarily unavailable.');
    }

    const prod = product.toUpperCase();
    const cleanId = String(slugOrId).trim();

    // 1. Locate Central Registry record
    let centralOrg = await withDbRetry((client) =>
      client.organization.findFirst({
        where: {
          product: prod,
          OR: [
            { id: cleanId },
            { slug: cleanId.toLowerCase() },
            { remoteOrgId: cleanId },
          ],
        },
      })
    );

    const downstreamTargetId = prod === 'MEDISCAN'
      ? (centralOrg?.slug || cleanId)
      : (centralOrg?.remoteOrgId || centralOrg?.slug || cleanId);

    // 2. Delete from Downstream Product
    let downstreamResult = null;
    if (prod === 'MEDISCAN') {
      console.info(`[MediScan Delete] Dispatching downstream delete for slug '${downstreamTargetId}'.`);
      try {
        downstreamResult = await mediscanService.deleteOrganization(downstreamTargetId);
        console.info(`[MediScan Delete] Downstream deletion succeeded for '${downstreamTargetId}'.`);
      } catch (err) {
        const isConfirmedMissingOrg =
          err.statusCode === 404 &&
          typeof err.details?.error === 'string' &&
          err.details.error.toLowerCase().includes('organization not found');

        console.warn(`[MediScan Delete] Downstream error for '${downstreamTargetId}' (status=${err.statusCode || 'NETWORK'}): ${err.message}`);
        if (!isConfirmedMissingOrg) {
          throw err;
        }
      }
    } else if (prod === 'REDCARPET') {
      try {
        downstreamResult = await redcarpetService.deleteShop(downstreamTargetId);
      } catch (err) {
        console.warn(`[RedCarpet Downstream Delete Warning]: ${err.message}`);
      }
    }

    // 3. Delete from Central Registry (cascading subscriptions)
    if (centralOrg) {
      await withDbRetry((client) =>
        client.$transaction(
          async (tx) => {
            await tx.subscription.deleteMany({
              where: { organizationId: centralOrg.id },
            });
            await tx.organization.delete({
              where: { id: centralOrg.id },
            });
          },
          {
            maxWait: 10000,
            timeout: 20000,
          }
        )
      );
    }

    return {
      deleted: true,
      id: centralOrg?.id || cleanId,
      slug: centralOrg?.slug || cleanId,
      downstream: downstreamResult,
    };
  }

  /**
   * Merged MediScan Organizations List
   * Unifies central registry records with any historical MediScan API organizations
   */
  async getMergedMediScanOrganizations(query = {}) {
    if (!prisma) {
      throw new Error('Database connection is temporarily unavailable.');
    }

    const { search = '', page = 1, limit = 50, status = 'ALL' } = query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    // 1 & 2. Concurrently fetch Central Registry records and Remote MediScan records in parallel
    const [centralPromiseResult, livePromiseResult] = await Promise.allSettled([
      this.getOrganizations({
        product: 'MEDISCAN',
        search,
        page: 1,
        limit: 100,
        status: status !== 'ALL' ? status : undefined,
      }),
      mediscanService.getOrganizations({ search, limit: 100 }),
    ]);

    const centralResult =
      centralPromiseResult.status === 'fulfilled'
        ? centralPromiseResult.value
        : { organizations: [], total: 0 };
    const liveRes =
      livePromiseResult.status === 'fulfilled'
        ? livePromiseResult.value
        : null;
    const liveList = Array.isArray(liveRes?.organizations) ? liveRes.organizations : [];

    const centralMap = new Map();
    for (const org of centralResult.organizations) {
      centralMap.set(org.slug.toLowerCase(), org);
    }

    // 3. Merge: Live records enriched with central subscription data
    const combinedMap = new Map();

    for (const remote of liveList) {
      const slugKey = (remote.doctorWebName || remote.name || '').toLowerCase();
      const centralMatch = centralMap.get(slugKey);

      const merged = {
        id: centralMatch?.id || remote.id || slugKey,
        product: 'MEDISCAN',
        doctorWebName: slugKey,
        name: centralMatch?.name || remote.name || slugKey,
        email: centralMatch?.email || remote.email || '',
        phone: centralMatch?.phone || remote.phone || '',
        orgType: centralMatch?.orgType || remote.orgType || 'HOSPITAL',
        businessType: centralMatch?.businessType || remote.businessType || 'individual',
        description: centralMatch?.description || '',
        status: centralMatch ? centralMatch.status : remote.status,
        enabled: (centralMatch ? centralMatch.status === 'ACTIVE' : remote.status === 'ACTIVE'),
        planName: centralMatch?.subscriptionPlan || remote.planName || 'Standard Medical',
        planId: centralMatch?.planId || remote.planId || null,
        planPrice: centralMatch?.planPrice !== undefined ? centralMatch.planPrice : remote.planPrice,
        subscriptionStartDate: centralMatch?.subscriptionStartDate || remote.serviceStartDate,
        subscriptionEndDate: centralMatch?.subscriptionEndDate || remote.serviceEndDate,
        serviceStartDate: centralMatch?.subscriptionStartDate || remote.serviceStartDate,
        serviceEndDate: centralMatch?.subscriptionEndDate || remote.serviceEndDate,
        validUntil: centralMatch?.subscriptionEndDate
          ? new Date(centralMatch.subscriptionEndDate).toLocaleDateString()
          : remote.validUntil || 'Active',
        isExpired: centralMatch?.isExpired ?? false,
        source: centralMatch ? 'CENTRAL_REGISTRY' : 'MEDISCAN_REMOTE',
        createdAt: centralMatch?.createdAt || null,
      };

      combinedMap.set(slugKey, merged);
    }

    // 4. Include any central records that weren't in the remote list
    for (const [slugKey, centralOrg] of centralMap.entries()) {
      if (!combinedMap.has(slugKey)) {
        combinedMap.set(slugKey, {
          ...centralOrg,
          doctorWebName: centralOrg.slug,
          planName: centralOrg.subscriptionPlan,
          source: 'CENTRAL_REGISTRY',
        });
      }
    }

    const allMerged = Array.from(combinedMap.values());

    // Apply status filter if required
    let filtered = allMerged;
    if (status && status !== 'ALL') {
      filtered = allMerged.filter((o) => (o.status || '').toUpperCase() === status.toUpperCase());
    }

    const total = filtered.length;
    const paginated = filtered.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    return {
      configured: true,
      connected: true,
      organizations: paginated,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    };
  }

  /**
   * Merged RedCarpet Organizations List
   * Unifies central registry records with live RedCarpet businesses/shops
   */
  async getMergedRedCarpetOrganizations(query = {}) {
    if (!prisma) {
      throw new Error('Database connection is temporarily unavailable.');
    }

    const { search = '', page = 1, limit = 50, status = 'ALL' } = query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    // 1 & 2. Concurrently fetch Central Registry records and Remote RedCarpet records in parallel
    const [centralPromiseResult, livePromiseResult] = await Promise.allSettled([
      this.getOrganizations({
        product: 'REDCARPET',
        search,
        page: 1,
        limit: 100,
        status: status !== 'ALL' ? status : undefined,
      }),
      redcarpetService.getShops({ search, limit: 100 }),
    ]);

    const centralResult =
      centralPromiseResult.status === 'fulfilled'
        ? centralPromiseResult.value
        : { organizations: [], total: 0 };
    const liveRes =
      livePromiseResult.status === 'fulfilled'
        ? livePromiseResult.value
        : null;
    const liveList = Array.isArray(liveRes?.organizations) ? liveRes.organizations : [];

    const centralByRemoteId = new Map();
    const centralBySlug = new Map();
    const centralById = new Map();
    for (const org of centralResult.organizations) {
      centralById.set(org.id.toLowerCase(), org);
      if (org.remoteOrgId) {
        centralByRemoteId.set(String(org.remoteOrgId).toLowerCase(), org);
      }
      if (org.slug) {
        centralBySlug.set(org.slug.toLowerCase(), org);
      }
    }

    // 3. Merge: Live records enriched with central subscription data
    const combinedMap = new Map();

    for (const remote of liveList) {
      const remoteId = String(remote.id || '').toLowerCase();
      const slugKey = (remote.title || remote.businessName || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const centralMatch =
        centralByRemoteId.get(remoteId) ||
        centralById.get(remoteId) ||
        centralBySlug.get(slugKey);

      const merged = {
        id: centralMatch?.id || remote.id || remoteId,
        remoteOrgId: remote.id || centralMatch?.remoteOrgId || null,
        product: 'REDCARPET',
        slug: centralMatch?.slug || slugKey,
        name: centralMatch?.name || remote.title || remote.businessName || 'Unnamed Business',
        title: centralMatch?.name || remote.title || remote.businessName || 'Unnamed Business',
        businessName: centralMatch?.name || remote.title || remote.businessName || 'Unnamed Business',
        email: centralMatch?.email || remote.email || '',
        phone: centralMatch?.phone || remote.contactPhone || '',
        contactPhone: centralMatch?.phone || remote.contactPhone || '',
        city: remote.city || '',
        address: remote.address || '',
        description: centralMatch?.description || remote.description || '',
        status: centralMatch ? centralMatch.status : (remote.subscriptionStatus || remote.status || 'ACTIVE'),
        subscriptionStatus: centralMatch ? centralMatch.status : (remote.subscriptionStatus || remote.status || 'ACTIVE'),
        enabled: (centralMatch?.status === 'ACTIVE' || remote.subscriptionStatus === 'ACTIVE' || remote.status === 'ACTIVE'),
        planName: centralMatch?.subscriptionPlan || remote.planName || 'Standard Plan',
        planId: centralMatch?.planId || null,
        planPrice: centralMatch?.planPrice !== undefined ? centralMatch.planPrice : 0,
        subscriptionStartDate: centralMatch?.subscriptionStartDate || remote.createdAt,
        subscriptionEndDate: centralMatch?.subscriptionEndDate || remote.expiresAt,
        validUntil: centralMatch?.subscriptionEndDate
          ? new Date(centralMatch.subscriptionEndDate).toLocaleDateString()
          : remote.validUntil || 'Active',
        isExpired: centralMatch?.isExpired ?? false,
        source: centralMatch ? 'CENTRAL_REGISTRY' : 'REDCARPET_REMOTE',
        createdAt: centralMatch?.createdAt || remote.createdAt || null,
      };

      const key = (centralMatch?.id || remote.id || slugKey).toLowerCase();
      combinedMap.set(key, merged);
    }

    // 4. Include any central records that weren't matched in the live list
    for (const org of centralResult.organizations) {
      const key = org.id.toLowerCase();
      if (!combinedMap.has(key)) {
        combinedMap.set(key, {
          ...org,
          title: org.name,
          businessName: org.name,
          contactPhone: org.phone,
          planName: org.subscriptionPlan,
          subscriptionStatus: org.status,
          enabled: org.status === 'ACTIVE',
          source: 'CENTRAL_REGISTRY',
        });
      }
    }

    const allMerged = Array.from(combinedMap.values());

    // Apply status filter if required
    let filtered = allMerged;
    if (status && status !== 'ALL') {
      filtered = allMerged.filter((o) => (o.status || '').toUpperCase() === status.toUpperCase());
    }

    const total = filtered.length;
    const paginated = filtered.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    return {
      configured: true,
      connected: true,
      organizations: paginated,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    };
  }

  /**
   * Merged OrderEasy Organizations List
   * Unifies central registry records with live OrderEasy businesses
   */
  async getMergedOrderEasyOrganizations(query = {}) {
    if (!prisma) {
      throw new Error('Database connection is temporarily unavailable.');
    }

    const { search = '', page = 1, limit = 50, status = 'ALL' } = query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    // 1 & 2. Concurrently fetch Central Registry records and Remote OrderEasy businesses
    const [centralPromiseResult, livePromiseResult] = await Promise.allSettled([
      this.getOrganizations({
        product: 'ORDEREASY',
        search,
        page: 1,
        limit: 100,
        status: status !== 'ALL' && status !== 'LOCKED' && status !== 'EXPIRED' ? status : undefined,
      }),
      orderEasyService.getBusinesses(),
    ]);

    const centralResult =
      centralPromiseResult.status === 'fulfilled'
        ? centralPromiseResult.value
        : { organizations: [], total: 0 };
    const liveRes =
      livePromiseResult.status === 'fulfilled'
        ? livePromiseResult.value
        : null;
    const liveList = Array.isArray(liveRes?.businesses) ? liveRes.businesses : [];

    const centralByRemoteId = new Map();
    const centralBySlug = new Map();
    const centralById = new Map();
    const centralByPhone = new Map();
    for (const org of centralResult.organizations) {
      centralById.set(org.id.toLowerCase(), org);
      if (org.remoteOrgId) {
        centralByRemoteId.set(String(org.remoteOrgId).toLowerCase(), org);
      }
      if (org.slug) {
        centralBySlug.set(org.slug.toLowerCase(), org);
      }
      if (org.phone) {
        centralByPhone.set(org.phone.replace(/\D/g, ''), org);
      }
    }

    // 3. Merge: Live records enriched with central subscription data
    const combinedMap = new Map();

    for (const remote of liveList) {
      const remoteId = String(remote.id || '').toLowerCase();
      const slugKey = (remote.name || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const rawPhoneDigits = (remote.phone || '').replace(/\D/g, '');

      const centralMatch =
        centralByRemoteId.get(remoteId) ||
        centralById.get(remoteId) ||
        centralBySlug.get(slugKey) ||
        (rawPhoneDigits ? centralByPhone.get(rawPhoneDigits) : null);

      const effectiveEndDate = centralMatch?.subscriptionEndDate || remote.expireAt || null;
      const expDate = effectiveEndDate ? new Date(effectiveEndDate) : null;
      const now = new Date();
      const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const expMidnight = expDate && !Number.isNaN(expDate.getTime())
        ? new Date(expDate.getFullYear(), expDate.getMonth(), expDate.getDate())
        : null;
      const diffDays = expMidnight
        ? Math.round((expMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24))
        : null;
      const isExpired = diffDays !== null
        ? diffDays < 0
        : Boolean(remote.isExpired);
      const daysRemaining = diffDays !== null
        ? Math.max(0, diffDays)
        : (remote.daysRemaining !== undefined ? remote.daysRemaining : 0);

      const resolvedPlanName =
        centralMatch?.plan?.name ||
        (centralMatch?.subscriptionPlan && centralMatch.subscriptionPlan !== 'Standard Plan' ? centralMatch.subscriptionPlan : null) ||
        remote.plan?.name ||
        remote.planName ||
        centralMatch?.subscriptionPlan ||
        null;

      const merged = {
        id: centralMatch?.id || remote.id || remoteId,
        remoteOrgId: remote.id || centralMatch?.remoteOrgId || null,
        product: 'ORDEREASY',
        slug: centralMatch?.slug || slugKey,
        name: centralMatch?.name || remote.name || 'Unnamed Business',
        businessName: centralMatch?.name || remote.name || 'Unnamed Business',
        ownerName: remote.adminUser?.name || centralMatch?.name || 'Administrator',
        email: centralMatch?.email || remote.adminUser?.email || '',
        phone: centralMatch?.phone || remote.phone || remote.adminUser?.phone || '',
        status: isExpired ? 'EXPIRED' : (centralMatch ? centralMatch.status : 'ACTIVE'),
        subscriptionStatus: isExpired ? 'EXPIRED' : (centralMatch ? centralMatch.status : 'ACTIVE'),
        enabled: (centralMatch?.status === 'ACTIVE' || !isExpired),
        planName: resolvedPlanName,
        planId: centralMatch?.planId || remote.planId || null,
        planPrice: centralMatch?.planPrice !== undefined ? centralMatch.planPrice : (remote.plan?.price !== undefined ? Number(remote.plan.price) : null),
        subscriptionStartDate: centralMatch?.subscriptionStartDate || null,
        subscriptionEndDate: effectiveEndDate,
        expireAt: effectiveEndDate,
        daysRemaining,
        isExpired,
        outletsCount: remote.outletsCount || (Array.isArray(remote.outlets) ? remote.outlets.length : 1),
        outlets: remote.outlets || [],
        adminUser: remote.adminUser || null,
        isLocked: remote.adminUser?.isLocked || false,
        source: centralMatch ? 'CENTRAL_REGISTRY' : 'ORDEREASY_REMOTE',
        createdAt: centralMatch?.createdAt || null,
      };

      const key = (centralMatch?.id || remote.id || slugKey).toLowerCase();
      combinedMap.set(key, merged);
    }

    // 4. Include any central records that weren't matched in the live list
    for (const org of centralResult.organizations) {
      const key = org.id.toLowerCase();
      if (!combinedMap.has(key)) {
        const expDate = org.subscriptionEndDate ? new Date(org.subscriptionEndDate) : null;
        const now = new Date();
        const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const expMidnight = expDate && !Number.isNaN(expDate.getTime())
          ? new Date(expDate.getFullYear(), expDate.getMonth(), expDate.getDate())
          : null;
        const diffDays = expMidnight
          ? Math.round((expMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24))
          : null;

        combinedMap.set(key, {
          ...org,
          product: 'ORDEREASY',
          businessName: org.name,
          ownerName: org.name,
          planName: org.plan?.name || org.subscriptionPlan || null,
          source: 'CENTRAL_REGISTRY',
          outletsCount: 1,
          isLocked: false,
          isExpired: diffDays !== null ? diffDays < 0 : Boolean(org.isExpired),
          daysRemaining: diffDays !== null ? Math.max(0, diffDays) : (org.daysRemaining || 0),
        });
      }
    }

    const allMerged = Array.from(combinedMap.values());

    // Apply filters
    let filtered = allMerged;
    if (search) {
      const s = search.toLowerCase();
      filtered = filtered.filter(
        (o) =>
          (o.name && o.name.toLowerCase().includes(s)) ||
          (o.ownerName && o.ownerName.toLowerCase().includes(s)) ||
          (o.phone && o.phone.includes(s)) ||
          (o.email && o.email.toLowerCase().includes(s))
      );
    }

    if (status && status !== 'ALL') {
      if (status.toUpperCase() === 'LOCKED') {
        filtered = filtered.filter((o) => o.isLocked);
      } else if (status.toUpperCase() === 'EXPIRED') {
        filtered = filtered.filter((o) => o.isExpired);
      } else {
        filtered = filtered.filter((o) => (o.status || '').toUpperCase() === status.toUpperCase());
      }
    }

    const total = filtered.length;
    const paginated = filtered.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    return {
      configured: true,
      connected: livePromiseResult.status === 'fulfilled',
      organizations: paginated,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    };
  }

  /**
   * Central Query for Registered Organizations with filters and pagination
   */
  async getOrganizations(query = {}) {
    if (!prisma) {
      throw new Error('Database connection is temporarily unavailable.');
    }

    const { product, status, search, page = 1, limit = 50 } = query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const where = {};

    if (product && ['MEDISCAN', 'REDCARPET', 'ORDEREASY'].includes(product.toUpperCase())) {
      where.product = product.toUpperCase();
    }

    if (status && ['ACTIVE', 'INACTIVE', 'SUSPENDED'].includes(status.toUpperCase())) {
      where.status = status.toUpperCase();
    }

    if (search && search.trim()) {
      const term = search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
        { slug: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [total, organizations] = await Promise.all([
      withDbRetry((client) => client.organization.count({ where })),
      withDbRetry((client) =>
        client.organization.findMany({
          where,
          include: {
            plan: {
              select: {
                id: true,
                name: true,
                price: true,
                currency: true,
                validityDuration: true,
                billingPeriodUnit: true,
                status: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limitNum,
        })
      ),
    ]);

    const now = new Date();
    const formatted = organizations.map((org) => {
      const isExpired = org.subscriptionEndDate < now;
      return {
        id: org.id,
        product: org.product,
        name: org.name,
        email: org.email,
        slug: org.slug,
        phone: org.phone,
        businessType: org.businessType,
        orgType: org.orgType,
        description: org.description,
        status: isExpired ? 'EXPIRED' : org.status,
        provisioningStatus: org.provisioningStatus,
        provisioningError: org.provisioningError,
        remoteOrgId: org.remoteOrgId,
        subscriptionPlan: org.plan?.name || 'Standard Plan',
        planId: org.currentPlanId,
        planPrice: org.plan ? Number(org.plan.price) : 0,
        subscriptionStartDate: org.subscriptionStartDate,
        subscriptionEndDate: org.subscriptionEndDate,
        isExpired,
        createdAt: org.createdAt,
      };
    });

    return {
      organizations: formatted,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    };
  }

  /**
   * Retrieve Genuine Production Dashboard Statistics directly from PostgreSQL
   */
  async getSummaryMetrics() {
    if (!prisma) {
      return {
        databaseConnected: false,
        totalOrganizations: 0,
        mediscanOrganizations: 0,
        redcarpetOrganizations: 0,
        ordereasyOrganizations: 0,
        activeSubscriptions: 0,
        expiredSubscriptions: 0,
        upcomingExpirations: 0,
        activePlansCount: 0,
        recentActivity: [],
      };
    }

    const now = new Date();
    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const [metricsRows, activePlans, recentLogs] = await Promise.all([
      withDbRetry((client) => client.$queryRaw`
        SELECT
          COUNT(*)::int AS "totalOrgs",
          COUNT(*) FILTER (WHERE product = 'MEDISCAN')::int AS "mediscanOrgs",
          COUNT(*) FILTER (WHERE product = 'REDCARPET')::int AS "redcarpetOrgs",
          COUNT(*) FILTER (WHERE product = 'ORDEREASY')::int AS "ordereasyOrgs",
          COUNT(*) FILTER (WHERE status = 'ACTIVE' AND "subscriptionEndDate" >= ${now})::int AS "activeSubs",
          COUNT(*) FILTER (WHERE "subscriptionEndDate" < ${now})::int AS "expiredSubs",
          COUNT(*) FILTER (WHERE status = 'ACTIVE' AND "subscriptionEndDate" >= ${now} AND "subscriptionEndDate" <= ${thirtyDaysFromNow})::int AS "upcomingExpirations"
        FROM final_qms.organizations;
      `),
      withDbRetry((client) => client.subscriptionPlan.count({
        where: { status: 'Active' },
      })),
      withDbRetry((client) => client.adminActivityLog.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          admin: {
            select: { name: true, email: true },
          },
        },
      })),
    ]);

    const metrics = (Array.isArray(metricsRows) && metricsRows[0]) ? metricsRows[0] : {};

    return {
      databaseConnected: true,
      totalOrganizations: metrics.totalOrgs || 0,
      mediscanOrganizations: metrics.mediscanOrgs || 0,
      redcarpetOrganizations: metrics.redcarpetOrgs || 0,
      ordereasyOrganizations: metrics.ordereasyOrgs || 0,
      activeSubscriptions: metrics.activeSubs || 0,
      expiredSubscriptions: metrics.expiredSubs || 0,
      upcomingExpirations: metrics.upcomingExpirations || 0,
      activePlansCount: activePlans || 0,
      recentActivity: (recentLogs || []).map((log) => ({
        id: log.id,
        action: log.action,
        details: log.details,
        ipAddress: log.ipAddress,
        createdAt: log.createdAt,
        adminName: log.admin?.name || 'Super Admin',
        adminEmail: log.admin?.email,
      })),
    };
  }

  /**
   * Resolve or synchronize OrderEasy downstream plan UUID for a central Final QMS plan
   * Ensures Final QMS is the source of truth while OrderEasy receives its internal UUID
   */
  async resolveOrderEasyPlanId(plan) {
    if (!plan) return null;

    // 1. If already mapped, return it
    if (plan.orderEasyPlanId && String(plan.orderEasyPlanId).trim()) {
      return String(plan.orderEasyPlanId).trim();
    }

    try {
      // 2. Check if plan already exists downstream in OrderEasy
      const livePlans = await orderEasyService.getPlans();
      const existingDownstream = (livePlans?.plans || []).find(
        (p) =>
          p.id === plan.id ||
          (p.name && p.name.trim().toLowerCase() === plan.name.trim().toLowerCase()) ||
          (p.slug && p.slug.trim().toLowerCase() === plan.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'))
      );

      if (existingDownstream && existingDownstream.id) {
        await withDbRetry((client) =>
          client.subscriptionPlan.update({
            where: { id: plan.id },
            data: { orderEasyPlanId: existingDownstream.id },
          })
        ).catch(() => {});
        plan.orderEasyPlanId = existingDownstream.id;
        return existingDownstream.id;
      }

      // 3. Otherwise, create the corresponding plan downstream in OrderEasy
      const numMonths = plan.validityDuration || 1;
      const numDays = plan.durationDays || (numMonths === 12 ? 365 : numMonths * 30);
      const billingCycle =
        numDays >= 360 ? 'YEARLY' : numDays >= 180 ? 'HALF_YEARLY' : numDays >= 90 ? 'QUARTERLY' : 'MONTHLY';
      const slug = `${plan.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${numDays}d`;

      const downstreamRes = await orderEasyService.createPlan({
        name: plan.name.trim(),
        slug,
        billingCycle,
        durationDays: numDays,
        price: parseFloat(plan.price).toFixed(2),
        description: plan.description ? plan.description.trim() : `Central common plan: ${plan.name}`,
        isActive: plan.status === 'Active',
      });

      const downstreamId = downstreamRes?.plan?.id || downstreamRes?.id || null;
      if (downstreamId) {
        await withDbRetry((client) =>
          client.subscriptionPlan.update({
            where: { id: plan.id },
            data: { orderEasyPlanId: downstreamId, durationDays: numDays },
          })
        ).catch(() => {});
        plan.orderEasyPlanId = downstreamId;
        return downstreamId;
      }
    } catch (err) {
      console.warn(`[OrderEasy Plan Resolution Notice]: Could not resolve downstream plan: ${err.message}`);
    }

    return null;
  }
}

module.exports = new OrganizationService();
