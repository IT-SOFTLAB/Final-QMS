-- ==============================================================================
-- OrderEasy Operational Tables Schema Script
-- Targets exclusively: "ordereasy" schema
-- Safe, non-destructive, idempotent (IF NOT EXISTS)
-- DOES NOT TOUCH: "final_qms", "mediscan", "redcarpet", or "public"
-- ==============================================================================

-- 1. Create Enums if they do not exist
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'status' AND n.nspname = 'ordereasy') THEN
    CREATE TYPE "ordereasy"."status" AS ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'CANCELED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE t.typname = 'billstatus' AND n.nspname = 'ordereasy') THEN
    CREATE TYPE "ordereasy"."billstatus" AS ENUM('PAID', 'UNPAID');
  END IF;
END $$;

-- 2. Table: "ordereasy"."menu"
CREATE TABLE IF NOT EXISTS "ordereasy"."menu" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "image" TEXT NOT NULL,
  "fakePrice" NUMERIC(10, 2) NOT NULL,
  "price" NUMERIC(10, 2) NOT NULL,
  "isAvailable" BOOLEAN NOT NULL DEFAULT true,
  "outletId" TEXT NOT NULL REFERENCES "ordereasy"."outlet"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "idx_oe_menu_outletId" ON "ordereasy"."menu"("outletId");

-- 3. Table: "ordereasy"."token"
CREATE TABLE IF NOT EXISTS "ordereasy"."token" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "token" NUMERIC NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "ordereasy"."user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "outletId" TEXT NOT NULL REFERENCES "ordereasy"."outlet"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "idx_oe_token_outletId" ON "ordereasy"."token"("outletId");
CREATE INDEX IF NOT EXISTS "idx_oe_token_userId" ON "ordereasy"."token"("userId");

-- 4. Table: "ordereasy"."orders"
CREATE TABLE IF NOT EXISTS "ordereasy"."orders" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "status" "ordereasy"."status" NOT NULL DEFAULT 'PENDING',
  "billStatus" "ordereasy"."billstatus" NOT NULL DEFAULT 'UNPAID',
  "totalPrice" NUMERIC(10, 2) NOT NULL,
  "tableNo" TEXT,
  "userId" TEXT NOT NULL REFERENCES "ordereasy"."user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "outletId" TEXT NOT NULL REFERENCES "ordereasy"."outlet"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "idx_oe_orders_outletId" ON "ordereasy"."orders"("outletId");
CREATE INDEX IF NOT EXISTS "idx_oe_orders_userId" ON "ordereasy"."orders"("userId");
CREATE INDEX IF NOT EXISTS "idx_oe_orders_status" ON "ordereasy"."orders"("status");

-- 5. Table: "ordereasy"."OrderItems"
CREATE TABLE IF NOT EXISTS "ordereasy"."OrderItems" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "name" TEXT NOT NULL,
  "image" TEXT NOT NULL,
  "price" NUMERIC(10, 2) NOT NULL,
  "quantity" NUMERIC(10, 2) NOT NULL DEFAULT 1,
  "orderId" TEXT REFERENCES "ordereasy"."orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "ordereasy"."user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "menuId" TEXT REFERENCES "ordereasy"."menu"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "outletId" TEXT REFERENCES "ordereasy"."outlet"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "idx_oe_orderitems_orderId" ON "ordereasy"."OrderItems"("orderId");
CREATE INDEX IF NOT EXISTS "idx_oe_orderitems_userId" ON "ordereasy"."OrderItems"("userId");

-- 6. Table: "ordereasy"."reviews"
CREATE TABLE IF NOT EXISTS "ordereasy"."reviews" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "rating" INTEGER NOT NULL CHECK ("rating" >= 1 AND "rating" <= 5),
  "comment" TEXT,
  "outletId" TEXT NOT NULL REFERENCES "ordereasy"."outlet"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "ordereasy"."user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "idx_oe_reviews_outletId" ON "ordereasy"."reviews"("outletId");
CREATE INDEX IF NOT EXISTS "idx_oe_reviews_userId" ON "ordereasy"."reviews"("userId");

