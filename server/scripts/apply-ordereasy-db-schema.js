// ==============================================================================
// Safe & Non-Destructive Database Schema Integration for OrderEasy
// Preserves all existing tables, columns, rows, and relationships
// ==============================================================================

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { prisma, withDbRetry } = require('../src/config/prisma');

async function applyOrderEasySchema() {
  console.log('==================================================================');
  console.log('  Executing Safe OrderEasy PostgreSQL Database Integration');
  console.log('==================================================================');

  try {
    // 1. Safe Non-destructive Alterations on final_qms.subscription_plans
    console.log('[1/3] Adding product, durationDays, and orderEasyPlanId to final_qms.subscription_plans...');
    await withDbRetry((client) => client.$executeRawUnsafe(`
      ALTER TABLE "final_qms"."subscription_plans" 
      ADD COLUMN IF NOT EXISTS "product" TEXT NOT NULL DEFAULT 'COMMON';
    `));

    await withDbRetry((client) => client.$executeRawUnsafe(`
      ALTER TABLE "final_qms"."subscription_plans" 
      ADD COLUMN IF NOT EXISTS "durationDays" INTEGER;
    `));

    await withDbRetry((client) => client.$executeRawUnsafe(`
      ALTER TABLE "final_qms"."subscription_plans" 
      ADD COLUMN IF NOT EXISTS "orderEasyPlanId" TEXT;
    `));

    await withDbRetry((client) => client.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "subscription_plans_product_idx" 
      ON "final_qms"."subscription_plans"("product");
    `));

    await withDbRetry((client) => client.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "subscription_plans_orderEasyPlanId_idx" 
      ON "final_qms"."subscription_plans"("orderEasyPlanId");
    `));
    console.log('  -> final_qms.subscription_plans updated successfully.');

    // 2. Create isolated ordereasy PostgreSQL schema
    console.log('[2/3] Creating isolated schema "ordereasy" and its tables in PostgreSQL...');
    await withDbRetry((client) => client.$executeRawUnsafe(`
      CREATE SCHEMA IF NOT EXISTS "ordereasy";
    `));

    // Create enum safely
    await withDbRetry((client) => client.$executeRawUnsafe(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'UserRole' AND typnamespace = 'ordereasy'::regnamespace) THEN
          CREATE TYPE "ordereasy"."UserRole" AS ENUM('SUPERADMIN', 'ADMIN', 'COUNTER', 'CUSTOMER', 'RECEPTIONIST', 'USER');
        END IF;
      END$$;
    `));

    // Create ordereasy.subscription_plans
    await withDbRetry((client) => client.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ordereasy"."subscription_plans" (
        "id" TEXT PRIMARY KEY,
        "name" TEXT NOT NULL,
        "slug" TEXT UNIQUE NOT NULL,
        "description" TEXT,
        "price" NUMERIC(10, 2) NOT NULL DEFAULT '0.00',
        "billing_cycle" TEXT NOT NULL DEFAULT 'MONTHLY',
        "duration_days" INTEGER NOT NULL DEFAULT 30,
        "features" TEXT,
        "is_active" BOOLEAN NOT NULL DEFAULT true,
        "is_popular" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP DEFAULT now(),
        "updatedAt" TIMESTAMP DEFAULT now()
      );
    `));

    // Create ordereasy.franchise
    await withDbRetry((client) => client.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ordereasy"."franchise" (
        "id" TEXT PRIMARY KEY,
        "name" TEXT NOT NULL UNIQUE,
        "expire_at" TIMESTAMP NOT NULL,
        "phone" VARCHAR(20),
        "plan_id" TEXT,
        "createdAt" TIMESTAMP DEFAULT now(),
        "updatedAt" TIMESTAMP DEFAULT now()
      );
    `));

    // Create ordereasy.franchiseHistory
    await withDbRetry((client) => client.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ordereasy"."franchiseHistory" (
        "id" TEXT PRIMARY KEY,
        "name" TEXT NOT NULL,
        "franchiseId" TEXT NOT NULL,
        "plan_name" TEXT,
        "lastAllortedAt" TIMESTAMP DEFAULT now() NOT NULL,
        "createdAt" TIMESTAMP DEFAULT now(),
        "updatedAt" TIMESTAMP DEFAULT now(),
        CONSTRAINT "fk_franchise_history_franchise" 
          FOREIGN KEY ("franchiseId") REFERENCES "ordereasy"."franchise"("id") ON DELETE CASCADE ON UPDATE CASCADE
      );
    `));

    // Create ordereasy.user
    await withDbRetry((client) => client.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ordereasy"."user" (
        "id" TEXT PRIMARY KEY,
        "name" TEXT,
        "email" TEXT,
        "emailVerified" TIMESTAMP,
        "image" TEXT,
        "phone" VARCHAR(20) DEFAULT '',
        "username" TEXT UNIQUE,
        "password" TEXT,
        "failedAttempts" INTEGER DEFAULT 0,
        "lockedUntil" TIMESTAMP,
        "role" "ordereasy"."UserRole" NOT NULL DEFAULT 'USER',
        "franchiseId" TEXT,
        "createdAt" TIMESTAMP DEFAULT now(),
        "updatedAt" TIMESTAMP DEFAULT now(),
        CONSTRAINT "fk_user_franchise" 
          FOREIGN KEY ("franchiseId") REFERENCES "ordereasy"."franchise"("id") ON DELETE CASCADE ON UPDATE CASCADE
      );
    `));

    // Create ordereasy.outlet
    await withDbRetry((client) => client.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ordereasy"."outlet" (
        "id" TEXT PRIMARY KEY,
        "name" TEXT NOT NULL,
        "description" TEXT NOT NULL,
        "userId" TEXT NOT NULL,
        "image" TEXT NOT NULL,
        "phone" VARCHAR(20) NOT NULL,
        "franchiseId" TEXT NOT NULL,
        "openingTime" VARCHAR(20) NOT NULL,
        "closingTime" VARCHAR(20) NOT NULL,
        "isOpen" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP DEFAULT now(),
        "updatedAt" TIMESTAMP DEFAULT now(),
        CONSTRAINT "fk_outlet_user" 
          FOREIGN KEY ("userId") REFERENCES "ordereasy"."user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT "fk_outlet_franchise" 
          FOREIGN KEY ("franchiseId") REFERENCES "ordereasy"."franchise"("id") ON DELETE CASCADE ON UPDATE CASCADE
      );
    `));

    // Create ordereasy.account
    await withDbRetry((client) => client.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ordereasy"."account" (
        "userId" TEXT NOT NULL,
        "type" TEXT NOT NULL,
        "provider" TEXT NOT NULL,
        "providerAccountId" TEXT NOT NULL,
        "refresh_token" TEXT,
        "access_token" TEXT,
        "expires_at" INTEGER,
        "token_type" TEXT,
        "scope" TEXT,
        "id_token" TEXT,
        "session_state" TEXT,
        PRIMARY KEY ("provider", "providerAccountId"),
        CONSTRAINT "fk_account_user" 
          FOREIGN KEY ("userId") REFERENCES "ordereasy"."user"("id") ON DELETE CASCADE
      );
    `));
    console.log('  -> ordereasy schema and tables created successfully.');

    // 3. Verification & Validation
    console.log('[3/3] Verifying database schemas and columns...');
    const columns = await withDbRetry((client) => client.$queryRawUnsafe(`
      SELECT column_name, data_type, column_default 
      FROM information_schema.columns 
      WHERE table_schema = 'final_qms' AND table_name = 'subscription_plans';
    `));
    console.log('  -> final_qms.subscription_plans columns verified:', columns.map(c => c.column_name));

    const ordereasyTables = await withDbRetry((client) => client.$queryRawUnsafe(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'ordereasy';
    `));
    console.log('  -> ordereasy tables verified:', ordereasyTables.map(t => t.table_name));

    console.log('\n[SUCCESS] OrderEasy database integration completed without errors.');
  } catch (err) {
    console.error('[ERROR] Database integration failed:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

applyOrderEasySchema();

