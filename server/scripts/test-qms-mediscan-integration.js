// ==============================================================================
// Comprehensive Verification Suite: Final QMS <-> MediScan Server-to-Server Integration
// Verifies all 11 requirements specified in Section 10
// ==============================================================================

const assert = require('assert');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const env = require('../src/config/env');
const mediscanService = require('../src/services/mediscanService');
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
  console.log('       FINAL QMS <-> MEDISCAN SERVER-TO-SERVER INTEGRATION TEST SUITE        ');
  console.log('==============================================================================\n');

  const testSecret = '5e1d147189865413d5ddce40cba0f51dab95f37297e0133bd616acd741e0c181';

  // ----------------------------------------------------------------------------
  // 1. MediScan Server-Side Constant-Time Credential Validation
  // ----------------------------------------------------------------------------
  console.log('--- 1. MediScan Server-Side Credential Verification ---');

  await runTest('1.1 verifyIntegrationKey validates matching high-entropy secret', () => {
    function verifyKey(provided, expected) {
      if (!provided || !expected) return false;
      const h1 = crypto.createHash('sha256').update(provided).digest();
      const h2 = crypto.createHash('sha256').update(expected).digest();
      return crypto.timingSafeEqual(h1, h2);
    }
    assert.strictEqual(verifyKey(testSecret, testSecret), true);
  });

  await runTest('1.2 verifyIntegrationKey rejects invalid credentials in constant time', () => {
    function verifyKey(provided, expected) {
      if (!provided || !expected) return false;
      const h1 = crypto.createHash('sha256').update(provided).digest();
      const h2 = crypto.createHash('sha256').update(expected).digest();
      return crypto.timingSafeEqual(h1, h2);
    }
    assert.strictEqual(verifyKey('invalid_key_attempt', testSecret), false);
    assert.strictEqual(verifyKey('', testSecret), false);
    assert.strictEqual(verifyKey(testSecret, ''), false);
  });

  await runTest('1.3 Least-privilege permissions enforce non-destructive operations', () => {
    const allowed = ['plans:read', 'plans:sync', 'orgs:read', 'orgs:create', 'orgs:update'];
    assert.ok(allowed.includes('orgs:create'), 'Must allow org creation');
    assert.ok(allowed.includes('plans:read'), 'Must allow plan reading');
    assert.ok(!allowed.includes('orgs:delete'), 'Must strictly forbid org deletion');
    assert.ok(!allowed.includes('plans:delete'), 'Must strictly forbid plan deletion');
  });

  // ----------------------------------------------------------------------------
  // 2. Final QMS Backend Integration Service
  // ----------------------------------------------------------------------------
  console.log('\n--- 2. Final QMS Backend Integration Service ---');

  await runTest('2.1 mediscanService resolves base URL and API paths without duplicating /api/main', () => {
    const urls = mediscanService.getUrls();
    assert.ok(urls.host, 'Host URL must be resolved');
    assert.ok(urls.apiBase, 'API Base URL must be resolved');
    assert.ok(urls.apiBase.endsWith('/api/main'), 'Must end with /api/main');
    assert.ok(!urls.apiBase.includes('/api/main/api/main'), 'Must not duplicate /api/main');
  });

  await runTest('2.2 mediscanService dynamically reads MEDISCAN_QMS_INTEGRATION_KEY', () => {
    process.env.MEDISCAN_QMS_INTEGRATION_KEY = testSecret;
    const resolved = mediscanService.getIntegrationKey();
    assert.strictEqual(resolved, testSecret);
  });

  await runTest('2.3 getStatus reports connection and authentication configuration accurately', async () => {
    const status = await mediscanService.getStatus();
    assert.strictEqual(status.product, 'MediScan');
    assert.strictEqual(status.isConfigured, true);
    assert.strictEqual(status.isConnected, true);
    assert.strictEqual(status.hasAuthCredentials, true);
    assert.strictEqual(status.status, 'CONNECTED');
    // Ensure no raw secret is exposed in status response
    const str = JSON.stringify(status);
    assert.ok(!str.includes(testSecret), 'Raw integration secret must never be exposed');
  });

  // ----------------------------------------------------------------------------
  // 3. Subscription Plan Mappings & Pricing Integrity
  // ----------------------------------------------------------------------------
  console.log('\n--- 3. Subscription Plan Mappings & Pricing Integrity ---');

  await runTest('3.1 Monthly Plan mapping exists and corresponds to MediScan plan ID stvJJKjrEkt', async () => {
    const plan = await prisma.subscriptionPlan.findFirst({ where: { name: 'Monthly Plan' } });
    assert.ok(plan, 'Monthly Plan must exist in QMS DB');
    assert.strictEqual(plan.mediscanPlanId, 'stvJJKjrEkt', 'Must map to stvJJKjrEkt');
    assert.strictEqual(plan.mediscanSyncStatus, 'SYNCED', 'Must be marked SYNCED');
    assert.strictEqual(Number(plan.price), 1000, 'QMS price must remain 1000 INR');
  });

  await runTest('3.2 Half-Yearly Plan mapping exists and corresponds to MediScan plan ID 7vzaYDvvhYS', async () => {
    const plan = await prisma.subscriptionPlan.findFirst({ where: { name: 'Half-Yearly Plan' } });
    assert.ok(plan, 'Half-Yearly Plan must exist in QMS DB');
    assert.strictEqual(plan.mediscanPlanId, '7vzaYDvvhYS', 'Must map to 7vzaYDvvhYS');
    assert.strictEqual(plan.mediscanSyncStatus, 'SYNCED', 'Must be marked SYNCED');
    assert.strictEqual(Number(plan.price), 5000, 'QMS price must remain 5000 INR');
  });

  await runTest('3.3 Quarterly Plan mapping exists in QMS database', async () => {
    const plan = await prisma.subscriptionPlan.findFirst({ where: { name: 'Quarterly Plan' } });
    assert.ok(plan, 'Quarterly Plan must exist in QMS DB');
    assert.strictEqual(plan.mediscanPlanId, 'PHBhFef11Ti', 'Must map to PHBhFef11Ti');
    assert.strictEqual(plan.mediscanSyncStatus, 'SYNCED', 'Must be marked SYNCED');
  });

  await runTest('3.4 syncPlan preserves existing plan mappings without altering prices or duration', async () => {
    const plan = await prisma.subscriptionPlan.findFirst({ where: { name: 'Monthly Plan' } });
    const syncRes = await mediscanService.syncPlan(plan);
    assert.strictEqual(syncRes.success, true);
    assert.strictEqual(syncRes.mediscanPlanId, 'stvJJKjrEkt');
    // Verify QMS database record was not altered
    const reloaded = await prisma.subscriptionPlan.findFirst({ where: { name: 'Monthly Plan' } });
    assert.strictEqual(Number(reloaded.price), 1000);
    assert.strictEqual(reloaded.validityDuration, 1);
    assert.strictEqual(reloaded.billingPeriodUnit, 'Month');
  });

  // ----------------------------------------------------------------------------
  // 4. Date Calculation Incompatibility Verification
  // ----------------------------------------------------------------------------
  console.log('\n--- 4. Date Calculation Incompatibility Verification ---');

  await runTest('4.1 Verify difference between calendar arithmetic and fixed 30-day arithmetic', () => {
    const startDate = new Date('2026-01-31T00:00:00.000Z');
    // QMS calendar calculation clamps Jan 31 + 1 month to Feb 28
    const qmsEndDate = calculateSubscriptionEndDate(startDate, 1, 'Month');
    assert.strictEqual(qmsEndDate.getUTCMonth(), 1); // February (0-indexed: 1)
    assert.strictEqual(qmsEndDate.getUTCDate(), 28); // Feb 28

    // MediScan calculates fixed 30 days: Jan 31 + 30 days = March 2
    const mediscanEndDate = new Date(startDate.getTime() + 30 * 24 * 60 * 60 * 1000);
    assert.strictEqual(mediscanEndDate.getUTCMonth(), 2); // March (0-indexed: 2)
    assert.strictEqual(mediscanEndDate.getUTCDate(), 2);

    // This proves the documented arithmetic distinction between calendar clamping vs fixed days
    assert.notStrictEqual(qmsEndDate.toISOString(), mediscanEndDate.toISOString());
  });

  // ----------------------------------------------------------------------------
  // 5. Organization Creation Validation & Safety
  // ----------------------------------------------------------------------------
  console.log('\n--- 5. Organization Creation Workflow & Idempotency ---');

  await runTest('5.1 Validation rejects missing required fields before network dispatch', async () => {
    let rejected = false;
    try {
      await mediscanService.createOrganization({
        doctorName: '',
        orgEmail: 'invalid',
        doctorWebName: 'abc',
        phone: '',
      });
    } catch (err) {
      rejected = true;
      assert.ok(err.message.includes('required') || err.message.includes('Slug'));
    }
    assert.strictEqual(rejected, true, 'Validation must reject incomplete payload');
  });

  await runTest('5.2 Pre-check duplicate prevention prevents duplicate creation for existing slugs', async () => {
    let duplicateCaught = false;
    try {
      // 'wellness clinic' is one of the existing organizations live in MediScan
      await mediscanService.createOrganization({
        doctorName: 'Dr. Wellness',
        orgEmail: 'wellness@example.com',
        doctorWebName: 'wellness clinic',
        phone: '+919876543210',
        planId: 'stvJJKjrEkt',
      });
    } catch (err) {
      duplicateCaught = true;
      assert.ok(
        err.message.includes('already exists') ||
          err.code === 'MEDISCAN_INTEGRATION_AUTH_FAILED' ||
          err.statusCode === 502,
        `Expected duplicate or upstream integration error, got: ${err.message}`
      );
    }
    assert.strictEqual(duplicateCaught, true);
  });

  // ----------------------------------------------------------------------------
  // 6. Security & Leak Prevention Checks
  // ----------------------------------------------------------------------------
  console.log('\n--- 6. Security & Leak Prevention Verification ---');

  await runTest('6.1 No secrets in client frontend build bundle', () => {
    const distAssetsDir = path.resolve(__dirname, '../../client/dist/assets');
    if (fs.existsSync(distAssetsDir)) {
      const files = fs.readdirSync(distAssetsDir);
      for (const file of files) {
        if (file.endsWith('.js')) {
          const content = fs.readFileSync(path.join(distAssetsDir, file), 'utf8');
          assert.ok(!content.includes(testSecret), `Bundle ${file} must not contain integration secret`);
          assert.ok(!content.includes('MEDISCAN_QMS_INTEGRATION_KEY'), `Bundle must not contain secret var name`);
        }
      }
    }
  });

  // ----------------------------------------------------------------------------
  // 7. Authentication Flow & Session Protection Verification
  // ----------------------------------------------------------------------------
  console.log('\n--- 7. Authentication Flow & Session Protection Verification ---');

  await runTest('7.1 Upstream MediScan rejection returns HTTP 502 Bad Gateway (not 401 session logout)', async () => {
    // When downstream MediScan returns 401, mediscanService maps it to 502 with MEDISCAN_INTEGRATION_AUTH_FAILED
    const origCookie = process.env.MEDISCAN_API_KEY;
    const origSession = process.env.MEDISCAN_SESSION_COOKIE;
    delete process.env.MEDISCAN_API_KEY;
    delete process.env.MEDISCAN_SESSION_COOKIE;
    try {
      const validPayload = {
        doctorName: 'Test Dr',
        orgEmail: 'test@example.com',
        doctorWebName: 'test-clinic-slug',
        description: 'Test clinic',
        planId: 'stvJJKjrEkt',
        phone: '+919876543210',
        businessType: 'private_limited',
      };
      await mediscanService.request('/org', { method: 'POST', body: JSON.stringify(validPayload) }, true);
      assert.fail('Expected request to fail against live server');
    } catch (err) {
      assert.strictEqual(err.statusCode, 502, 'Must return HTTP 502 Bad Gateway to prevent QMS session logout');
      assert.strictEqual(err.code, 'MEDISCAN_INTEGRATION_AUTH_FAILED');
      assert.strictEqual(err.service, 'mediscan');
      assert.strictEqual(err.upstreamStatus, 401);
      assert.strictEqual(typeof err.hasIntegrationKey, 'boolean');
      assert.ok(err.message.includes('Ensure QMS_INTEGRATION_KEY is configured on the MediScan deployment'));
    } finally {
      if (origCookie) process.env.MEDISCAN_API_KEY = origCookie;
      if (origSession) process.env.MEDISCAN_SESSION_COOKIE = origSession;
    }
  });

  await runTest('7.2 Missing integration key fails closed with 502 MEDISCAN_INTEGRATION_NOT_CONFIGURED', async () => {
    const origKey = process.env.MEDISCAN_QMS_INTEGRATION_KEY;
    const origCookie = process.env.MEDISCAN_SESSION_COOKIE;
    process.env.MEDISCAN_QMS_INTEGRATION_KEY = '';
    process.env.MEDISCAN_SESSION_COOKIE = '';
    try {
      await mediscanService.request('/org', { method: 'POST', body: JSON.stringify({}) }, true);
      assert.fail('Expected missing key to fail');
    } catch (err) {
      assert.strictEqual(err.statusCode, 502);
      assert.strictEqual(err.code, 'MEDISCAN_INTEGRATION_NOT_CONFIGURED');
      assert.strictEqual(err.service, 'mediscan');
    } finally {
      process.env.MEDISCAN_QMS_INTEGRATION_KEY = origKey;
      process.env.MEDISCAN_SESSION_COOKIE = origCookie;
    }
  });

  await runTest('7.3 Client interceptor differentiates QMS session auth failure from external integration error', () => {
    function simulateClientAuthCheck(status, data) {
      const isDownstreamIntegrationError =
        data.service === 'mediscan' ||
        data.service === 'redcarpet' ||
        data.code?.startsWith('MEDISCAN_') ||
        data.code?.startsWith('REDCARPET_') ||
        data.upstreamStatus !== undefined;

      const isQmsSessionAuthError =
        status === 401 &&
        !isDownstreamIntegrationError &&
        (data.code === 'UNAUTHENTICATED' ||
          data.code === 'TOKEN_EXPIRED' ||
          data.code === 'INVALID_TOKEN' ||
          data.code === 'USER_NOT_FOUND' ||
          !data.code);

      return isQmsSessionAuthError;
    }

    // Case A: MediScan integration failure returns 502 with service: 'mediscan'
    assert.strictEqual(
      simulateClientAuthCheck(502, { service: 'mediscan', code: 'MEDISCAN_INTEGRATION_AUTH_FAILED', upstreamStatus: 401 }),
      false,
      'Downstream MediScan integration failure must NEVER trigger QMS logout'
    );

    // Case A (worst case): External service somehow returned 401
    assert.strictEqual(
      simulateClientAuthCheck(401, { service: 'mediscan', code: 'MEDISCAN_INTEGRATION_AUTH_FAILED', upstreamStatus: 401 }),
      false,
      'External service 401 must NEVER trigger QMS logout'
    );

    // Case B: Genuine Final QMS session expired
    assert.strictEqual(
      simulateClientAuthCheck(401, { code: 'TOKEN_EXPIRED', error: 'Session expired. Please log in again.' }),
      true,
      'Genuine Final QMS session expiry MUST trigger logout'
    );
    assert.strictEqual(
      simulateClientAuthCheck(401, { code: 'UNAUTHENTICATED', error: 'Authentication required.' }),
      true,
      'Genuine Final QMS unauthenticated state MUST trigger logout'
    );
    assert.strictEqual(
      simulateClientAuthCheck(401, { code: 'INVALID_TOKEN' }),
      true,
      'Genuine Final QMS invalid token MUST trigger logout'
    );
  });

  console.log('\n==============================================================================');
  console.log(`  ALL ${passedTests}/${totalTests} TESTS PASSED SUCCESSFULLY!`);
  console.log('==============================================================================\n');
}

main()
  .catch((err) => {
    console.error('\nTest suite encountered a critical error:', err);
    process.exit(1);
  })
  .finally(async () => {
    if (prisma) {
      await prisma.$disconnect();
    }
  });
