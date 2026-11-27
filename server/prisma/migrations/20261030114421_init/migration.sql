-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "final_qms";

-- CreateTable
CREATE TABLE "final_qms"."super_admins" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "role" TEXT NOT NULL DEFAULT 'SUPER_ADMIN',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "super_admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "final_qms"."admin_activity_logs" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "details" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "final_qms"."portal_settings" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "portal_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "final_qms"."subscription_plans" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "validityDuration" INTEGER NOT NULL,
    "billingPeriodUnit" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "mediscanPlanId" TEXT,
    "mediscanSyncStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "mediscanSyncError" TEXT,
    "mediscanSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "super_admins_email_key" ON "final_qms"."super_admins"("email");

-- CreateIndex
CREATE UNIQUE INDEX "portal_settings_key_key" ON "final_qms"."portal_settings"("key");

-- CreateIndex
CREATE INDEX "subscription_plans_status_idx" ON "final_qms"."subscription_plans"("status");

-- CreateIndex
CREATE INDEX "subscription_plans_mediscanPlanId_idx" ON "final_qms"."subscription_plans"("mediscanPlanId");

-- AddForeignKey
ALTER TABLE "final_qms"."admin_activity_logs" ADD CONSTRAINT "admin_activity_logs_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "final_qms"."super_admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;
