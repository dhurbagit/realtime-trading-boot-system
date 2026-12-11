-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "AlertCondition" AS ENUM ('PRICE_ABOVE', 'PRICE_BELOW', 'RSI_ABOVE', 'RSI_BELOW');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "AlertStatus" AS ENUM ('ACTIVE', 'TRIGGERED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "IdeaBias" AS ENUM ('LONG', 'SHORT', 'NEUTRAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- CreateTable MarketSnapshot
CREATE TABLE IF NOT EXISTS "MarketSnapshot" (
    "id" SERIAL NOT NULL,
    "symbolId" INTEGER NOT NULL,
    "price" DECIMAL(20,8) NOT NULL,
    "changePercent" DECIMAL(10,4) NOT NULL,
    "high24h" DECIMAL(20,8) NOT NULL,
    "low24h" DECIMAL(20,8) NOT NULL,
    "volume24h" DECIMAL(30,8) NOT NULL,
    "quoteVolume24h" DECIMAL(30,8) NOT NULL,
    "rsi14" DECIMAL(10,4),
    "ema20" DECIMAL(20,8),
    "ema50" DECIMAL(20,8),
    "rating" TEXT NOT NULL DEFAULT 'NEUTRAL',
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MarketSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable PriceAlert
CREATE TABLE IF NOT EXISTS "PriceAlert" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "symbolId" INTEGER NOT NULL,
    "condition" "AlertCondition" NOT NULL,
    "targetValue" DECIMAL(20,8) NOT NULL,
    "note" TEXT,
    "status" "AlertStatus" NOT NULL DEFAULT 'ACTIVE',
    "triggeredPrice" DECIMAL(20,8),
    "triggeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PriceAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable ChartDrawing
CREATE TABLE IF NOT EXISTS "ChartDrawing" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "symbolId" INTEGER NOT NULL,
    "interval" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'HORIZONTAL_LINE',
    "label" TEXT,
    "price" DECIMAL(20,8) NOT NULL,
    "endPrice" DECIMAL(20,8),
    "startTime" TIMESTAMP(3),
    "endTime" TIMESTAMP(3),
    "color" TEXT NOT NULL DEFAULT '#f59e0b',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChartDrawing_pkey" PRIMARY KEY ("id")
);

-- CreateTable PineScript
CREATE TABLE IF NOT EXISTS "PineScript" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "code" TEXT NOT NULL,
    "symbol" TEXT NOT NULL DEFAULT 'BTCUSDT',
    "interval" TEXT NOT NULL DEFAULT '1m',
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PineScript_pkey" PRIMARY KEY ("id")
);

-- CreateTable BacktestRun
CREATE TABLE IF NOT EXISTS "BacktestRun" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "pineScriptId" INTEGER,
    "symbol" TEXT NOT NULL,
    "interval" TEXT NOT NULL,
    "strategy" TEXT NOT NULL,
    "candlesTested" INTEGER NOT NULL DEFAULT 0,
    "totalTrades" INTEGER NOT NULL DEFAULT 0,
    "winRate" DECIMAL(10,4) NOT NULL,
    "profitLoss" DECIMAL(20,8) NOT NULL,
    "maxDrawdown" DECIMAL(20,8) NOT NULL,
    "averageProfit" DECIMAL(20,8) NOT NULL,
    "averageLoss" DECIMAL(20,8) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BacktestRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable TradingIdea
CREATE TABLE IF NOT EXISTS "TradingIdea" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "symbolId" INTEGER NOT NULL,
    "interval" TEXT NOT NULL DEFAULT '1h',
    "bias" "IdeaBias" NOT NULL DEFAULT 'NEUTRAL',
    "title" TEXT NOT NULL,
    "analysis" TEXT NOT NULL,
    "entryPrice" DECIMAL(20,8),
    "stopLoss" DECIMAL(20,8),
    "takeProfit" DECIMAL(20,8),
    "likesCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TradingIdea_pkey" PRIMARY KEY ("id")
);

-- CreateTable IdeaComment
CREATE TABLE IF NOT EXISTS "IdeaComment" (
    "id" SERIAL NOT NULL,
    "ideaId" INTEGER NOT NULL,
    "userId" INTEGER,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IdeaComment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MarketSnapshot_symbolId_capturedAt_idx" ON "MarketSnapshot"("symbolId", "capturedAt");
CREATE INDEX IF NOT EXISTS "PriceAlert_symbolId_status_idx" ON "PriceAlert"("symbolId", "status");
CREATE INDEX IF NOT EXISTS "ChartDrawing_symbolId_interval_idx" ON "ChartDrawing"("symbolId", "interval");
CREATE INDEX IF NOT EXISTS "TradingIdea_symbolId_createdAt_idx" ON "TradingIdea"("symbolId", "createdAt");

-- AddForeignKey
ALTER TABLE "MarketSnapshot" ADD CONSTRAINT "MarketSnapshot_symbolId_fkey" FOREIGN KEY ("symbolId") REFERENCES "Symbol"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PriceAlert" ADD CONSTRAINT "PriceAlert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PriceAlert" ADD CONSTRAINT "PriceAlert_symbolId_fkey" FOREIGN KEY ("symbolId") REFERENCES "Symbol"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChartDrawing" ADD CONSTRAINT "ChartDrawing_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ChartDrawing" ADD CONSTRAINT "ChartDrawing_symbolId_fkey" FOREIGN KEY ("symbolId") REFERENCES "Symbol"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PineScript" ADD CONSTRAINT "PineScript_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BacktestRun" ADD CONSTRAINT "BacktestRun_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BacktestRun" ADD CONSTRAINT "BacktestRun_pineScriptId_fkey" FOREIGN KEY ("pineScriptId") REFERENCES "PineScript"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TradingIdea" ADD CONSTRAINT "TradingIdea_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "TradingIdea" ADD CONSTRAINT "TradingIdea_symbolId_fkey" FOREIGN KEY ("symbolId") REFERENCES "Symbol"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IdeaComment" ADD CONSTRAINT "IdeaComment_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "TradingIdea"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IdeaComment" ADD CONSTRAINT "IdeaComment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
