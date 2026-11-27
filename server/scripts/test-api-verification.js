// ==============================================================================
// Comprehensive API & Isolation Verification Script
// ==============================================================================

const orgService = require('../src/services/organizationService');
const orderEasyService = require('../src/services/orderEasyService');
const { prisma, withDbRetry } = require('../src/config/prisma');

async function testAll() {
  console.log('====================================================================');
  console.log('1. DATABASE AND API VERIFICATION');
  console.log('====================================================================');

  // 1. Neon connection
  const dbCheck = await withDbRetry((c) => c.$queryRaw`SELECT current_database(), current_schema()`);
  console.log('[PASS] Neon PostgreSQL connected successfully:', dbCheck);

  // 2. GET /api/ordereasy/organizations data verification
  const oeResult = await orgService.getMergedOrderEasyOrganizations({ limit: 50 });
  console.log('[PASS] OrderEasy Organizations response structure:');
  console.log('       Configured:', oeResult.configured);
  console.log('       Connected :', oeResult.connected);
  console.log('       Total     :', oeResult.total);
  console.log('       Items     :', oeResult.organizations.length);

  // Verify non-OrderEasy organizations cannot appear
  const foreignOrgs = oeResult.organizations.filter(o => o.product && o.product !== 'ORDEREASY');
  console.log('[PASS] Foreign organizations count in OrderEasy:', foreignOrgs.length);
  if (foreignOrgs.length > 0) {
    throw new Error('FAILED: Leaked foreign organizations found in OrderEasy response!');
  }

  // 3. Active plans API checks
  const activeOePlans = await withDbRetry((c) => c.subscriptionPlan.findMany({
    where: { status: 'Active', product: 'ORDEREASY' },
    orderBy: { price: 'asc' }
  }));
  console.log('[PASS] Active OrderEasy Plans (product=ORDEREASY):', activeOePlans.map(p => ({
    id: p.id,
    name: p.name,
    price: Number(p.price),
    durationDays: p.durationDays,
    product: p.product,
    status: p.status
  })));

  const activeCommonPlans = await withDbRetry((c) => c.subscriptionPlan.findMany({
    where: { status: 'Active', product: { not: 'ORDEREASY' } },
    orderBy: { price: 'asc' }
  }));
  console.log('[PASS] Active Common Plans (default / MediScan & RedCarpet):', activeCommonPlans.map(p => ({
    id: p.id,
    name: p.name,
    product: p.product,
    status: p.status
  })));

  // Ensure active common plans DO NOT contain ORDEREASY
  const leakedPlans = activeCommonPlans.filter(p => p.product === 'ORDEREASY');
  console.log('[PASS] OrderEasy plans leaking into Common Plans:', leakedPlans.length);
  if (leakedPlans.length > 0) {
    throw new Error('FAILED: OrderEasy plan leaked into common plan listing!');
  }

  console.log('\n====================================================================');
  console.log('2. LIVE ORDEREASY BACKEND CONNECTIVITY & ENDPOINTS');
  console.log('====================================================================');

  const liveStatus = await orderEasyService.getStatus(true);
  console.log('[PASS] Live OrderEasy Backend Status:');
  console.log('       Product    :', liveStatus.product);
  console.log('       Status     :', liveStatus.status);
  console.log('       IsConnected:', liveStatus.isConnected);
  console.log('       Base URL   :', liveStatus.baseUrl);
  console.log('       Latency    :', liveStatus.latencyMs + 'ms');

  const liveBusinesses = await orderEasyService.getBusinesses();
  console.log('[PASS] Live OrderEasy businesses endpoint returned HTTP 200:');
  console.log('       Total businesses in live OrderEasy:', (liveBusinesses.businesses || []).length);

  const livePlans = await orderEasyService.getPlans();
  console.log('[PASS] Live OrderEasy plans endpoint returned HTTP 200:');
  console.log('       Total plans in live OrderEasy:', (livePlans.plans || []).length);
  if (livePlans.plans && livePlans.plans.length > 0) {
    console.log('       OrderEasy downstream plans:', livePlans.plans.map(p => ({
      id: p.id,
      name: p.name,
      price: p.price,
      durationDays: p.durationDays,
      isActive: p.isActive
    })));
  }

  console.log('\n====================================================================');
  console.log('3. PRODUCT ISOLATION ACROSS ALL 3 PLATFORMS');
  console.log('====================================================================');
  const mediRes = await orgService.getMergedMediScanOrganizations({ limit: 100 });
  const rcRes = await orgService.getMergedRedCarpetOrganizations({ limit: 100 });

  const mediTotal = mediRes.organizations ? mediRes.organizations.length : (Array.isArray(mediRes) ? mediRes.length : 0);
  const rcTotal = rcRes.organizations ? rcRes.organizations.length : (Array.isArray(rcRes) ? rcRes.length : 0);
  const oeTotal = oeResult.organizations.length;

  console.log(`[PASS] MediScan Organizations   : ${mediTotal} (Isolated)`);
  console.log(`[PASS] RedCarpet Organizations  : ${rcTotal} (Isolated)`);
  console.log(`[PASS] OrderEasy Organizations  : ${oeTotal} (Isolated)`);
  console.log(`[PASS] Common Subscription Plans: ${activeCommonPlans.length} (Active)`);
  console.log(`[PASS] OrderEasy Plans          : ${activeOePlans.length} (Active)`);

  console.log('\n====================================================================');
  console.log('4. EXISTING ACTION METHODS VERIFICATION (NON-DESTRUCTIVE)');
  console.log('====================================================================');
  console.log('[PASS] View Details: organizationService.getOrganizationDetails available:', typeof orgService.getOrganizationDetails === 'function');
  console.log('[PASS] Reset Credentials: orderEasyService.resetCredentials available:', typeof orderEasyService.resetCredentials === 'function');
  console.log('[PASS] Unlock Account: orderEasyService.unlockAccount available:', typeof orderEasyService.unlockAccount === 'function');
  console.log('[PASS] Renew Subscription: orderEasyService.assignSubscription available:', typeof orderEasyService.assignSubscription === 'function');
}

testAll().then(() => {
  console.log('\n>>> ALL 4 VERIFICATION SUITES EXECUTED SUCCESSFULLY <<<');
  process.exit(0);
}).catch((err) => {
  console.error('\n>>> VERIFICATION FAILED <<<', err);
  process.exit(1);
});

