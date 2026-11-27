-- CreateTable
CREATE TABLE "final_qms"."organizations" (
    "id" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "businessType" TEXT DEFAULT 'individual',
    "orgType" TEXT DEFAULT 'HOSPITAL',
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "provisioningStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
    "provisioningError" TEXT,
    "remoteOrgId" TEXT,
    "currentPlanId" TEXT NOT NULL,
    "subscriptionStartDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "subscriptionEndDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "final_qms"."subscriptions" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endDate" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "pricePaid" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "billingPeriodUnit" TEXT NOT NULL DEFAULT 'Month',
    "validityDuration" INTEGER NOT NULL,
    "renewalCount" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_product_slug_key" ON "final_qms"."organizations"("product", "slug");

-- CreateIndex
CREATE INDEX "organizations_product_idx" ON "final_qms"."organizations"("product");

-- CreateIndex
CREATE INDEX "organizations_status_idx" ON "final_qms"."organizations"("status");

-- CreateIndex
CREATE INDEX "organizations_subscriptionEndDate_idx" ON "final_qms"."organizations"("subscriptionEndDate");

-- CreateIndex
CREATE INDEX "subscriptions_organizationId_idx" ON "final_qms"."subscriptions"("organizationId");

-- CreateIndex
CREATE INDEX "subscriptions_status_idx" ON "final_qms"."subscriptions"("status");

-- CreateIndex
CREATE INDEX "subscriptions_endDate_idx" ON "final_qms"."subscriptions"("endDate");

-- AddForeignKey
ALTER TABLE "final_qms"."organizations" ADD CONSTRAINT "organizations_currentPlanId_fkey" FOREIGN KEY ("currentPlanId") REFERENCES "final_qms"."subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "final_qms"."subscriptions" ADD CONSTRAINT "subscriptions_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "final_qms"."organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "final_qms"."subscriptions" ADD CONSTRAINT "subscriptions_planId_fkey" FOREIGN KEY ("planId") REFERENCES "final_qms"."subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

