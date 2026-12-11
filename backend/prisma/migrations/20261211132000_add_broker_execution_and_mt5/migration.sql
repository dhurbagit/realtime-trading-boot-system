-- AlterTable ExchangeAccount
ALTER TABLE "ExchangeAccount"
  ADD COLUMN IF NOT EXISTS "brokerType" TEXT NOT NULL DEFAULT 'BINANCE_TESTNET',
  ADD COLUMN IF NOT EXISTS "endpointUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "accountRef" TEXT,
  ADD COLUMN IF NOT EXISTS "serverName" TEXT,
  ADD COLUMN IF NOT EXISTS "maxOrderUsd" DECIMAL(20,8) NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS "killSwitch" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable LiveOrderLog
CREATE TABLE IF NOT EXISTS "LiveOrderLog" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "exchangeAccountId" INTEGER,
    "brokerType" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "orderType" TEXT NOT NULL DEFAULT 'MARKET',
    "quantity" DECIMAL(20,8) NOT NULL,
    "requestedPrice" DECIMAL(20,8),
    "executedPrice" DECIMAL(20,8),
    "stopLoss" DECIMAL(20,8),
    "takeProfit" DECIMAL(20,8),
    "externalOrderId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "mode" TEXT NOT NULL DEFAULT 'TESTNET',
    "responseRaw" TEXT,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LiveOrderLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LiveOrderLog_userId_createdAt_idx" ON "LiveOrderLog"("userId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "LiveOrderLog" ADD CONSTRAINT "LiveOrderLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LiveOrderLog" ADD CONSTRAINT "LiveOrderLog_exchangeAccountId_fkey" FOREIGN KEY ("exchangeAccountId") REFERENCES "ExchangeAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
