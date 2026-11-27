// ==============================================================================
// Super Admin Bootstrap Initialization Script — Final QMS
//
// Safe and Idempotent:
// - If the Super Admin does not exist, it creates the admin account.
// - If the Super Admin already exists, it verifies existence and DOES NOT overwrite
//   the password unless the explicit `--reset-password` CLI argument is supplied.
//
// Usage:
//   npm run bootstrap:admin
// Or to explicitly reset password:
//   npm run bootstrap:admin -- --reset-password
// ==============================================================================

const path = require('path');
const dotenv = require('dotenv');

// Load env from server/.env and root .env
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const { prisma } = require('../src/config/prisma');
const bcrypt = require('bcryptjs');

async function bootstrapSuperAdmin() {
  console.log('===============================================================');
  console.log('  Final QMS — Central Super Admin Bootstrap Tool');
  console.log('===============================================================');

  const args = process.argv.slice(2);
  const shouldResetPassword = args.includes('--reset-password');

  const email = (process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const name = (process.env.BOOTSTRAP_ADMIN_NAME || 'Super Administrator').trim();

  if (!email || !password) {
    console.error('❌ Error: Both BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must be provided in .env');
    console.error('Example:');
    console.error('  BOOTSTRAP_ADMIN_EMAIL="superadmin@finalqms.local"');
    console.error('  BOOTSTRAP_ADMIN_PASSWORD="StrongProductionPassword!2026"');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('❌ Error: BOOTSTRAP_ADMIN_PASSWORD must be at least 8 characters long.');
    process.exit(1);
  }

  try {
    console.log('Connecting to PostgreSQL database...');
    await prisma.$connect();
    console.log('✅ Connected to database.');

    const existingAdmin = await prisma.superAdmin.findUnique({
      where: { email },
    });

    if (existingAdmin) {
      if (shouldResetPassword) {
        console.log(`⚠️  --reset-password flag detected. Updating Super Admin password for: ${email}...`);
        const passwordHash = await bcrypt.hash(password, 12);
        const updated = await prisma.superAdmin.update({
          where: { id: existingAdmin.id },
          data: {
            name,
            passwordHash,
            isActive: true,
            role: 'SUPER_ADMIN',
          },
        });
        console.log(`✅ Super Admin password reset successfully!`);
        console.log(`   ID:    ${updated.id}`);
        console.log(`   Email: ${updated.email}`);
      } else {
        console.log(`ℹ️  Super Admin account already exists for: ${email}`);
        console.log(`   Skipping password overwrite to preserve existing credentials.`);
        console.log(`   (To force a password reset, run with --reset-password)`);
        console.log(`   ID:    ${existingAdmin.id}`);
        console.log(`   Status: Active (${existingAdmin.isActive})`);
      }
    } else {
      console.log(`Creating new Super Admin account for: ${email}...`);
      const passwordHash = await bcrypt.hash(password, 12);

      const created = await prisma.superAdmin.create({
        data: {
          email,
          name,
          passwordHash,
          role: 'SUPER_ADMIN',
          isActive: true,
        },
      });

      console.log(`🎉 Super Admin created successfully!`);
      console.log(`   ID:    ${created.id}`);
      console.log(`   Name:  ${created.name}`);
      console.log(`   Email: ${created.email}`);
      console.log(`   Role:  ${created.role}`);
    }

    console.log('===============================================================');
    console.log('  Initialization check complete.');
    console.log('===============================================================');
    process.exit(0);
  } catch (error) {
    console.error('❌ Failed to bootstrap Super Admin:', error.message);
    if (error.code === 'P1001') {
      console.error('   Hint: Unable to connect to PostgreSQL. Check your DATABASE_URL in .env');
    }
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

bootstrapSuperAdmin();
