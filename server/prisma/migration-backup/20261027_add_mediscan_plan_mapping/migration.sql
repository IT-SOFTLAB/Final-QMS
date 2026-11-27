-- ==============================================================================
-- Migration: Add MediScan Subscription Plan Mapping and Synchronization Status
-- Safe, non-destructive, backward-compatible column additions
-- ==============================================================================

-- AlterTable: Add MediScan mapping and sync status tracking columns
ALTER TABLE "subscription_plans"
ADD COLUMN IF NOT EXISTS "mediscanPlanId" TEXT,
ADD COLUMN IF NOT EXISTS "mediscanSyncStatus" TEXT NOT NULL DEFAULT 'PENDING',
ADD COLUMN IF NOT EXISTS "mediscanSyncError" TEXT,
ADD COLUMN IF NOT EXISTS "mediscanSyncedAt" TIMESTAMP(3);

-- CreateIndex: Index on mediscanPlanId for fast cross-product lookups
CREATE INDEX IF NOT EXISTS "subscription_plans_mediscanPlanId_idx" ON "subscription_plans"("mediscanPlanId");
