// ==============================================================================
// One-Time Secure Super Admin Password Reset Tool — Final QMS
//
// SAFETY GUARANTEES:
// - Targets strictly the existing Super Admin account (superadmin@finalqms.local)
// - NEVER creates duplicate accounts
// - DOES NOT touch any other user accounts or database tables
// - Uses bcrypt with 12 salt rounds (standard production hashing)
//
// Usage:
//   node scripts/reset-admin-password.js "<NEW_PASSWORD>"
// Example:
//   node scripts/reset-admin-password.js "12345678J"
// ==============================================================================

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { prisma, withDbRetry } = require('../src/config/prisma');
const bcrypt = require('bcryptjs');

async function resetPassword() {
  const newPassword = process.argv[2];

  if (!newPassword || newPassword.trim().length < 8) {
    console.error('❌ Error: You must supply a new password of at least 8 characters.');
    console.error('Usage: node scripts/reset-admin-password.js "<NEW_PASSWORD>"');
    process.exit(1);
  }

  const email = (process.env.BOOTSTRAP_ADMIN_EMAIL || 'superadmin@finalqms.local').trim().toLowerCase();

  console.log(`Connecting to database to locate existing Super Admin: ${email}...`);
  await prisma.$connect();

  const existingAdmin = await prisma.superAdmin.findUnique({
    where: { email },
  });

  if (!existingAdmin) {
    console.error(`❌ Error: Super Admin with email "${email}" was not found in the database.`);
    console.error('No new accounts will be created.');
    process.exit(1);
  }

  console.log(`Found existing account:`);
  console.log(`  ID:     ${existingAdmin.id}`);
  console.log(`  Email:  ${existingAdmin.email}`);
  console.log(`  Role:   ${existingAdmin.role}`);
  console.log(`  Status: ${existingAdmin.isActive ? 'Active' : 'Inactive'}`);

  console.log('Generating bcrypt hash (12 salt rounds)...');
  const passwordHash = await bcrypt.hash(newPassword.trim(), 12);

  await withDbRetry((client) =>
    client.superAdmin.update({
      where: { id: existingAdmin.id },
      data: {
        passwordHash,
        isActive: true,
      },
    })
  );

  console.log('✅ Password successfully updated for existing Super Admin account.');
  console.log(`   You can now log in at http://localhost:5173 with email: ${email}`);

  await prisma.$disconnect();
}

resetPassword().catch((err) => {
  console.error('Reset failed:', err.message);
  process.exit(1);
});

