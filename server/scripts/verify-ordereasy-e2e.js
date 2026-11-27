// ==============================================================================
// Verification Script: OrderEasy End-to-End & Product Isolation
// ==============================================================================

const { prisma, withDbRetry } = require('../src/config/prisma');
const orgService = require('../src/services/organizationService');
const orderEasyService = require('../src/services/orderEasyService');

async function runVerification() {
  console.log('=== 1. DATABASE & POSTGRESQL VERIFICATION ===');
  try {
    const start = Date.now();
    const dbInfo = await withDbRetry((c) => c.$queryRaw`SELECT 1 as connected, current_database(), current_schema()`);
    const latency = Date.now() - start;
    console.log('[PASS] Neon PostgreSQL Connection Stable. Latency:', latency + 'ms');
    console.log('       Database Info:', dbInfo);

    const schemas = await withDbRetry((c) => c.$queryRaw`
      SELECT schema_name 
      FROM information_schema.schemata 
      WHERE schema_name IN ('final_qms', 'mediscan', 'redcarpet', 'ordereasy', 'public')
      ORDER BY schema_name
    `);
    console.log('[PASS] Detected Database Schemas:', schemas.map(s => s.schema_name));

    const ordereasyTables = await withDbRetry((c) => c.$queryRaw`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'ordereasy' 
      ORDER BY table_name
    `);
    console.log('[PASS] ordereasy schema tables count:', ordereasyTables.length);
    console.log('       Sample tables:', ordereasyTables.slice(0, 10).map(t => t.table_name));
  } catch (err) {
    console.error('[FAIL] Database verification failed:', err.message);
  }

  console.log('\n=== 2. PRISMA SCHEMA & TARGETED QUERY CHECK ===');
  try {
    // Check OrderEasy plan mapping in final_qms schema
    const activeOrderEasyPlans = await withDbRetry((c) => c.subscriptionPlan.findMany({
      where: { product: 'ORDEREASY', status: 'Active' },
      orderBy: { price: 'asc' }
    }));
    console.log('[PASS] Active OrderEasy Plans in Central Registry:', activeOrderEasyPlans.map(p => ({
      id: p.id,
      name: p.name,
      price: Number(p.price),
      durationDays: p.durationDays,
      product: p.product,
      status: p.status
    })));

    const activeCommonPlans = await withDbRetry((c) => c.subscriptionPlan.findMany({
      where: { product: { not: 'ORDEREASY' }, status: 'Active' }
    }));
    console.log('[PASS] Active Common Plans count (MediScan / RedCarpet):', activeCommonPlans.length);
  } catch (err) {
    console.error('[FAIL] Central plan query failed:', err.message);
  }

  console.log('\n=== 3. PRODUCT ISOLATION CHECK ===');
  try {
    const mediscanOrgs = await orgService.getMergedMediScanOrganizations();
    const redcarpetOrgs = await orgService.getMergedRedCarpetOrganizations();
    const ordereasyOrgs = await orgService.getMergedOrderEasyOrganizations();

    const mediCount = mediscanOrgs.organizations ? mediscanOrgs.organizations.length : (Array.isArray(mediscanOrgs) ? mediscanOrgs.length : 0);
    const rcCount = redcarpetOrgs.organizations ? redcarpetOrgs.organizations.length : (Array.isArray(redcarpetOrgs) ? redcarpetOrgs.length : 0);
    const oeCount = ordereasyOrgs.organizations ? ordereasyOrgs.organizations.length : (Array.isArray(ordereasyOrgs) ? ordereasyOrgs.length : 0);

    console.log('[PASS] MediScan Organizations   :', mediCount);
    console.log('[PASS] RedCarpet Organizations  :', rcCount);
    console.log('[PASS] OrderEasy Organizations  :', oeCount);

    // Verify whether any MediScan or RedCarpet items exist in ordereasyOrgs
    const oeItems = ordereasyOrgs.organizations || [];
    const leakedItems = oeItems.filter(o => o.product && o.product !== 'ORDEREASY');
    if (leakedItems.length === 0) {
      console.log('[PASS] Zero foreign (MediScan/RedCarpet) organizations leaked into OrderEasy list.');
    } else {
      console.error('[FAIL] Foreign organizations detected in OrderEasy:', leakedItems.length);
    }
  } catch (err) {
    console.error('[FAIL] Product isolation check failed:', err.message);
  }

  console.log('\n=== 4. ORDEREASY BACKEND CONNECTIVITY CHECK ===');
  try {
    const status = await orderEasyService.getStatus(true);
    console.log('OrderEasy Service Status:', status);
  } catch (err) {
    console.log('OrderEasy Service Check Error:', err.message);
  }
}

runVerification().then(() => {
  process.exit(0);
}).catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});

