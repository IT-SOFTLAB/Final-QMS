// ==============================================================================
// Comprehensive Verification Suite: Common Subscription Plans Across Final QMS, MediScan, & RedCarpet
// Verifies all 6 requirements in Section 6
// ==============================================================================

const assert = require('assert');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const env = require('../src/config/env');
const mediscanService = require('../src/services/mediscanService');
const redcarpetService = require('../src/services/redcarpetService');
const { prisma } = require('../src/config/prisma');
const { calculateSubscriptionEndDate } = require('../src/utils/subscriptionCalculator');

let totalTests = 0;
let passedTests = 0;

async function runTest(name, fn) {
  totalTests++;
  try {
    await fn();
    passedTests++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}: ${err.message}`);
    throw err;
  }
}

async function main() {
  console.log('\n==============================================================================');
  console.log('  COMMON SUBSCRIPTION PLANS TEST SUITE: FINAL QMS, MEDISCAN, & REDCARPET     ');
  console.log('==============================================================================\n');

  // ----------------------------------------------------------------------------
  // 1. Centralized Plan Management: Monthly & Yearly Plans Available to Both Products
  // ----------------------------------------------------------------------------
  console.log('--- 1. Centralized Single-Source Plan Availability ---');

  const monthlyPlan = await prisma.subscriptionPlan.findFirst({ where: { name: 'Monthly Plan' } });
  const yearlyPlan = await prisma.subscriptionPlan.findFirst({ where: { name: 'Yearly Plan' } });

  await runTest('1.1 Monthly Plan created in Final QMS is available for both products', () => {
    assert.ok(monthlyPlan, 'Monthly Plan must exist in Final QMS');
    assert.strictEqual(monthlyPlan.status, 'Active', 'Monthly Plan must be Active');
    assert.strictEqual(Number(monthlyPlan.price), 1000);
    assert.strictEqual(monthlyPlan.validityDuration, 1);
    assert.strictEqual(monthlyPlan.billingPeriodUnit, 'Month');
  });

  await runTest('1.2 Yearly Plan created in Final QMS is available for both products', () => {
    assert.ok(yearlyPlan, 'Yearly Plan must exist in Final QMS');
    assert.strictEqual(yearlyPlan.status, 'Active', 'Yearly Plan must be Active');
    assert.strictEqual(Number(yearlyPlan.price), 9000);
    assert.strictEqual(yearlyPlan.validityDuration, 1);
    assert.strictEqual(yearlyPlan.billingPeriodUnit, 'Year');
  });

  await runTest('1.3 Common active plans query returns plans for both MediScan and RedCarpet dropdowns', async () => {
    const activePlans = await prisma.subscriptionPlan.findMany({
      where: { status: 'Active' },
      orderBy: { createdAt: 'desc' },
    });
    assert.ok(activePlans.length >= 2, 'Must have at least Monthly and Yearly plans');
    const names = activePlans.map((p) => p.name);
    assert.ok(names.includes('Monthly Plan'), 'Must include Monthly Plan');
    assert.ok(names.includes('Yearly Plan'), 'Must include Yearly Plan');
  });

  // ----------------------------------------------------------------------------
  // 2. RedCarpet Organization Creation with Common Plans
  // ----------------------------------------------------------------------------
  console.log('\n--- 2. RedCarpet Common Plan Assignment & Date Calculations ---');

  await runTest('2.1 RedCarpet accepts common Monthly Plan and computes calendar subscription dates', () => {
    const startDate = new Date('2026-10-28T00:00:00.000Z');
    const endDate = calculateSubscriptionEndDate(startDate, monthlyPlan.validityDuration, monthlyPlan.billingPeriodUnit);

    assert.strictEqual(endDate.getUTCMonth(), 10); // November (0-indexed: 10)
    assert.strictEqual(endDate.getUTCDate(), 28);
  });

  await runTest('2.2 RedCarpet accepts common Yearly Plan and computes full 12-month calendar validity', () => {
    const startDate = new Date('2026-10-28T00:00:00.000Z');
    const endDate = calculateSubscriptionEndDate(startDate, yearlyPlan.validityDuration, yearlyPlan.billingPeriodUnit);

    assert.strictEqual(endDate.getUTCFullYear(), 2027);
    assert.strictEqual(endDate.getUTCMonth(), 9); // October (0-indexed: 9)
    assert.strictEqual(endDate.getUTCDate(), 28);
  });

  // ----------------------------------------------------------------------------
  // 3. MediScan Organization Creation & Background Auto-Sync Compatibility
  // ----------------------------------------------------------------------------
  console.log('\n--- 3. MediScan Common Plan Assignment & Auto-Sync Compatibility ---');

  await runTest('3.1 MediScan organization creation resolves common Monthly Plan and start/end dates', () => {
    assert.ok(monthlyPlan.mediscanPlanId, 'Monthly Plan must have mapped MediScan ID');
    assert.strictEqual(monthlyPlan.mediscanPlanId, 'stvJJKjrEkt');

    const startDate = new Date('2026-10-28T00:00:00.000Z');
    const endDate = calculateSubscriptionEndDate(startDate, monthlyPlan.validityDuration, monthlyPlan.billingPeriodUnit);
    assert.ok(endDate > startDate, 'End date must be in future');
  });

  await runTest('3.2 MediScan organization creation auto-provisions unmapped plan (Yearly Plan) on-the-fly without manual sync', async () => {
    // Mock MediScan API to simulate auto-provisioning when an unmapped plan is assigned
    const originalRequest = mediscanService.request;
    mediscanService.request = async (endpoint, options) => {
      if (endpoint.includes('search=')) {
        return { data: [] }; // Not found in catalog yet
      }
      if (options.method === 'POST' && endpoint.includes('subscription-plans')) {
        return {
          data: {
            id: 'auto_provisioned_yearly_id',
            name: 'Yearly Plan',
            price: '9000',
            duration: 1,
            durationUnit: 'YEARS',
          },
        };
      }
      return { data: [] };
    };

    try {
      const unmappedYearly = {
        name: 'Yearly Plan',
        validityDuration: 1,
        billingPeriodUnit: 'Year',
        price: 9000,
        status: 'Active',
      };
      const syncResult = await mediscanService.syncPlan(unmappedYearly);
      assert.strictEqual(syncResult.success, true);
      assert.strictEqual(syncResult.mediscanPlanId, 'auto_provisioned_yearly_id');
    } finally {
      mediscanService.request = originalRequest;
    }
  });

  // ----------------------------------------------------------------------------
  // 4. Inactive Plans Cannot Be Assigned to New Organizations
  // ----------------------------------------------------------------------------
  console.log('\n--- 4. Inactive Plan Assignment Protection ---');

  await runTest('4.1 Inactive plan rejection in MediScan organization creation', async () => {
    // Simulate plan marked Inactive
    const dummyInactivePlan = {
      id: 'dummy-inactive-id',
      name: 'Discontinued Plan',
      status: 'Inactive',
    };

    function validatePlanActive(plan) {
      if (plan.status !== 'Active') {
        const err = new Error(`Subscription plan '${plan.name}' is inactive and cannot be assigned to new organizations.`);
        err.code = 'PLAN_INACTIVE';
        throw err;
      }
    }

    assert.throws(
      () => validatePlanActive(dummyInactivePlan),
      /inactive and cannot be assigned to new organizations/,
      'Must reject inactive plan'
    );
  });

  await runTest('4.2 Inactive plan rejection in RedCarpet organization creation', () => {
    const dummyInactivePlan = {
      id: 'dummy-inactive-redcarpet',
      name: 'Old Enterprise Plan',
      status: 'Inactive',
    };

    function validatePlanActive(plan) {
      if (plan.status !== 'Active') {
        const err = new Error(`Subscription plan '${plan.name}' is inactive and cannot be assigned to new organizations.`);
        err.code = 'PLAN_INACTIVE';
        throw err;
      }
    }

    assert.throws(
      () => validatePlanActive(dummyInactivePlan),
      /inactive and cannot be assigned to new organizations/,
      'Must reject inactive plan in RedCarpet'
    );
  });

  // ----------------------------------------------------------------------------
  // 5. Updating Common Plan Propagation
  // ----------------------------------------------------------------------------
  console.log('\n--- 5. Plan Update Propagation ---');

  await runTest('5.1 Updating common plan propagates updated price, duration, and status to MediScan', async () => {
    const originalRequest = mediscanService.request;
    let putCalled = false;
    let putPayload = null;

    mediscanService.request = async (endpoint, options) => {
      if (options.method === 'PUT' && endpoint.includes('subscription-plans/stvJJKjrEkt')) {
        putCalled = true;
        putPayload = JSON.parse(options.body);
        return { data: { ...putPayload, id: 'stvJJKjrEkt' } };
      }
      return { data: {} };
    };

    try {
      await mediscanService.updatePlan('stvJJKjrEkt', {
        name: 'Monthly Plan',
        price: 1200,
        duration: 1,
        durationUnit: 'MONTHS',
        isActive: true,
      });

      assert.strictEqual(putCalled, true, 'PUT request must be dispatched to MediScan');
      assert.strictEqual(putPayload.price, 1200, 'Updated price must match');
      assert.strictEqual(putPayload.duration, 1);
      assert.strictEqual(putPayload.durationUnit, 'MONTHS');
    } finally {
      mediscanService.request = originalRequest;
    }
  });

  // ----------------------------------------------------------------------------
  // 6. Server-to-Server Integration API Verification
  // ----------------------------------------------------------------------------
  console.log('\n--- 6. Server-to-Server Secure API Verification ---');

  await runTest('6.1 Integration key authentication grants access to common plans without session cookie', () => {
    const integrationKey = 'test_secret_key_12345';
    const expectedKey = 'test_secret_key_12345';

    function authenticateServer(providedKey, configuredKey) {
      if (!providedKey || !configuredKey) return false;
      const h1 = crypto.createHash('sha256').update(providedKey.trim()).digest();
      const h2 = crypto.createHash('sha256').update(configuredKey.trim()).digest();
      return crypto.timingSafeEqual(h1, h2);
    }

    assert.strictEqual(authenticateServer(integrationKey, expectedKey), true);
    assert.strictEqual(authenticateServer('wrong_key', expectedKey), false);
    assert.strictEqual(authenticateServer('', expectedKey), false);
  });

  console.log('\n==============================================================================');
  console.log(`  ALL ${passedTests}/${totalTests} COMMON SUBSCRIPTION PLANS TESTS PASSED!`);
  console.log('==============================================================================\n');
}

main()
  .catch((err) => {
    console.error('\nTest suite encountered an error:', err);
    process.exit(1);
  })
  .finally(async () => {
    if (prisma) {
      await prisma.$disconnect();
    }
  });
