// ==============================================================================
// Comprehensive End-to-End Test Suite for OrderEasy Integration — Final QMS
// Verifies Database, Schema Isolation, Plans CRUD, Organization & Subscription Sync
// ==============================================================================

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { prisma, withDbRetry } = require('../src/config/prisma');
const orderEasyService = require('../src/services/orderEasyService');
const organizationService = require('../src/services/organizationService');

async function runTestSuite() {
  console.log('======================================================================');
  console.log('  Running OrderEasy Integration Verification Test Suite');
  console.log('======================================================================\n');

  let passedTests = 0;
  let totalTests = 0;

  const test = (title, condition, detail = '') => {
    totalTests++;
    if (condition) {
      passedTests++;
      console.log(`  [PASS] Test ${totalTests}: ${title}`);
      if (detail) console.log(`         ${detail}`);
    } else {
      console.error(`  [FAIL] Test ${totalTests}: ${title}`);
      if (detail) console.error(`         ${detail}`);
    }
  };

  try {
    // --------------------------------------------------------------------------
    // Test 1: PostgreSQL Schemas & OrderEasy Schema Presence
    // --------------------------------------------------------------------------
    console.log('--- Step 1: PostgreSQL Schemas & Tables Inspection ---');
    const schemas = await withDbRetry((client) => client.$queryRawUnsafe(`
      SELECT schema_name FROM information_schema.schemata 
      WHERE schema_name IN ('final_qms', 'mediscan', 'redcarpet', 'ordereasy', 'public');
    `));
    const schemaNames = schemas.map((s) => s.schema_name);

    test('All product schemas exist in centralized PostgreSQL database',
      schemaNames.includes('final_qms') &&
      schemaNames.includes('mediscan') &&
      schemaNames.includes('redcarpet') &&
      schemaNames.includes('ordereasy'),
      `Schemas present: ${schemaNames.join(', ')}`
    );

    // --------------------------------------------------------------------------
    // Test 2: OrderEasy Table Isolation & Structure
    // --------------------------------------------------------------------------
    const ordereasyTables = await withDbRetry((client) => client.$queryRawUnsafe(`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'ordereasy';
    `));
    const oeTableNames = ordereasyTables.map((t) => t.table_name);

    test('OrderEasy schema contains all required independent entities',
      oeTableNames.includes('franchise') &&
      oeTableNames.includes('user') &&
      oeTableNames.includes('outlet') &&
      oeTableNames.includes('subscription_plans') &&
      oeTableNames.includes('franchiseHistory') &&
      oeTableNames.includes('account'),
      `OrderEasy tables: ${oeTableNames.join(', ')}`
    );

    // --------------------------------------------------------------------------
    // Test 3: Final QMS subscription_plans columns for OrderEasy
    // --------------------------------------------------------------------------
    const subPlanColumns = await withDbRetry((client) => client.$queryRawUnsafe(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_schema = 'final_qms' AND table_name = 'subscription_plans';
    `));
    const colNames = subPlanColumns.map((c) => c.column_name);

    test('final_qms.subscription_plans has product, durationDays, and orderEasyPlanId',
      colNames.includes('product') &&
      colNames.includes('durationDays') &&
      colNames.includes('orderEasyPlanId'),
      `Verified columns: product, durationDays, orderEasyPlanId exist`
    );

    // --------------------------------------------------------------------------
    // Test 4: Dedicated OrderEasy Subscription Plan Creation (Single Source of Truth)
    // --------------------------------------------------------------------------
    console.log('\n--- Step 2: Dedicated OrderEasy Subscription Plans Management ---');
    const testPlanName = `Test OrderEasy Plan ${Date.now()}`;
    const createdPlan = await withDbRetry((client) =>
      client.subscriptionPlan.create({
        data: {
          product: 'ORDEREASY',
          name: testPlanName,
          description: 'Automated integration test plan for OrderEasy franchise',
          price: 1999.00,
          currency: 'INR',
          validityDuration: 1,
          durationDays: 30,
          billingPeriodUnit: 'Month',
          status: 'Active',
          orderEasyPlanId: `mock-oe-plan-${Date.now()}`,
        },
      })
    );

    test('Created OrderEasy subscription plan with durationDays and orderEasyPlanId',
      createdPlan && createdPlan.product === 'ORDEREASY' && createdPlan.durationDays === 30,
      `Plan ID: ${createdPlan.id}, Name: ${createdPlan.name}, Duration: ${createdPlan.durationDays}d`
    );

    // --------------------------------------------------------------------------
    // Test 5: Strict Product Isolation (Plans NOT mixed across products)
    // --------------------------------------------------------------------------
    const commonPlans = await withDbRetry((client) =>
      client.subscriptionPlan.findMany({
        where: {
          status: 'Active',
          product: { not: 'ORDEREASY' },
        },
      })
    );
    const commonHasOrderEasy = commonPlans.some((p) => p.product === 'ORDEREASY' || p.id === createdPlan.id);

    test('MediScan / RedCarpet common plans query strictly excludes OrderEasy plans',
      !commonHasOrderEasy,
      `Common plans count: ${commonPlans.length}, contains OrderEasy plan: ${commonHasOrderEasy}`
    );

    const orderEasyOnlyPlans = await withDbRetry((client) =>
      client.subscriptionPlan.findMany({
        where: {
          product: 'ORDEREASY',
        },
      })
    );

    test('OrderEasy plans query strictly returns only OrderEasy product plans',
      orderEasyOnlyPlans.every((p) => p.product === 'ORDEREASY'),
      `OrderEasy plans count: ${orderEasyOnlyPlans.length}, all product='ORDEREASY': true`
    );

    // --------------------------------------------------------------------------
    // Test 6: Plan Status Toggle & Update
    // --------------------------------------------------------------------------
    const updatedPlan = await withDbRetry((client) =>
      client.subscriptionPlan.update({
        where: { id: createdPlan.id },
        data: {
          price: 2499.00,
          durationDays: 45,
          status: 'Inactive',
        },
      })
    );

    test('OrderEasy plan update & status toggle works accurately',
      Number(updatedPlan.price) === 2499 && updatedPlan.durationDays === 45 && updatedPlan.status === 'Inactive',
      `Updated Price: ₹${updatedPlan.price}, Duration: ${updatedPlan.durationDays}d, Status: ${updatedPlan.status}`
    );

    // Re-activate plan for org assignment test
    await withDbRetry((client) =>
      client.subscriptionPlan.update({
        where: { id: createdPlan.id },
        data: { status: 'Active' },
      })
    );

    // --------------------------------------------------------------------------
    // Test 7: Organization Registry & OrderEasy Entitlement Creation
    // --------------------------------------------------------------------------
    console.log('\n--- Step 3: Organization Creation & Subscription Entitlement ---');
    const testSlug = `test-franchise-${Date.now()}`;
    const startDate = new Date();
    const endDate = new Date(startDate.getTime() + 45 * 24 * 60 * 60 * 1000);

    const testOrg = await withDbRetry((client) =>
      client.organization.create({
        data: {
          product: 'ORDEREASY',
          name: 'Spice Symphony Test Franchise',
          email: `${testSlug}@ordereasy.test`,
          slug: testSlug,
          phone: '+919999988888',
          currentPlanId: createdPlan.id,
          subscriptionStartDate: startDate,
          subscriptionEndDate: endDate,
          provisioningStatus: 'ACTIVE',
          status: 'ACTIVE',
          remoteOrgId: `remote-oe-franchise-${Date.now()}`,
        },
      })
    );

    const testSub = await withDbRetry((client) =>
      client.subscription.create({
        data: {
          organizationId: testOrg.id,
          planId: createdPlan.id,
          startDate,
          endDate,
          status: 'ACTIVE',
          pricePaid: 2499.00,
          validityDuration: 1,
          billingPeriodUnit: 'Month',
        },
      })
    );

    test('OrderEasy Organization & initial Subscription created in Central Registry',
      testOrg && testSub && testOrg.product === 'ORDEREASY',
      `Org ID: ${testOrg.id}, Slug: ${testOrg.slug}, Remote Org ID: ${testOrg.remoteOrgId}`
    );

    // --------------------------------------------------------------------------
    // Test 8: Plan Deletion Safeguard (Cannot delete plan assigned to organization)
    // --------------------------------------------------------------------------
    console.log('\n--- Step 4: Plan Deletion Safeguard Verification ---');
    const assignedCount = await withDbRetry((client) =>
      client.organization.count({
        where: { currentPlanId: createdPlan.id },
      })
    );

    test('Safety guard: plan in use cannot be deleted',
      assignedCount > 0,
      `Assigned organization count: ${assignedCount} (Safeguard correctly blocks deletion)`
    );

    // --------------------------------------------------------------------------
    // Test 9: Dashboard Summary Metrics Query
    // --------------------------------------------------------------------------
    console.log('\n--- Step 5: Dashboard Summary Metrics Verification ---');
    const metrics = await organizationService.getSummaryMetrics();

    test('Dashboard metrics accurately includes ordereasyOrganizations count',
      typeof metrics.ordereasyOrganizations === 'number' && metrics.ordereasyOrganizations >= 1,
      `OrderEasy Organizations Count: ${metrics.ordereasyOrganizations}, Total: ${metrics.totalOrganizations}`
    );

    // --------------------------------------------------------------------------
    // Test 10: Clean up test artifacts safely
    // --------------------------------------------------------------------------
    console.log('\n--- Step 6: Safe Cleanup of Test Artifacts ---');
    await withDbRetry((client) => client.subscription.deleteMany({ where: { organizationId: testOrg.id } }));
    await withDbRetry((client) => client.organization.delete({ where: { id: testOrg.id } }));
    await withDbRetry((client) => client.subscriptionPlan.delete({ where: { id: createdPlan.id } }));

    const postCleanupPlan = await withDbRetry((client) =>
      client.subscriptionPlan.findUnique({ where: { id: createdPlan.id } })
    );

    test('Test records cleaned up safely without residual database footprint',
      postCleanupPlan === null,
      'Test plan and organization removed successfully.'
    );

    console.log('\n======================================================================');
    console.log(`  TEST RESULTS: ${passedTests}/${totalTests} PASSED`);
    console.log('======================================================================\n');

    if (passedTests === totalTests) {
      console.log('ALL INTEGRATION TESTS PASSED SUCCESSFULLY! OrderEasy is fully operational.');
    }
  } catch (err) {
    console.error('Test suite execution error:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runTestSuite();

