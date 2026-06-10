-- DropForeignKey
ALTER TABLE "PaperTrade" DROP CONSTRAINT "PaperTrade_signalId_fkey";

-- DropIndex
DROP INDEX "BotSetting_symbol_interval_key";

-- AlterTable
ALTER TABLE "AiAnalysisLog" ADD COLUMN     "userId" INTEGER;

-- AlterTable
ALTER TABLE "BotSetting" ADD COLUMN     "aiExplanationEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "paperTradingOnly" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "userId" INTEGER;

-- AlterTable
ALTER TABLE "Indicator" ADD COLUMN     "atr14" DECIMAL(20,8),
ADD COLUMN     "bollingerLower" DECIMAL(20,8),
ADD COLUMN     "bollingerMiddle" DECIMAL(20,8),
ADD COLUMN     "bollingerUpper" DECIMAL(20,8),
ADD COLUMN     "volumeAverage" DECIMAL(30,8);

-- AlterTable
ALTER TABLE "PaperTrade" ADD COLUMN     "accountId" INTEGER,
ADD COLUMN     "reason" TEXT,
ADD COLUMN     "result" "SignalStatus",
ADD COLUMN     "userId" INTEGER,
ALTER COLUMN "signalId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Signal" ADD COLUMN     "confidence" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rewardAmount" DECIMAL(20,8),
ADD COLUMN     "riskAmount" DECIMAL(20,8),
ADD COLUMN     "suggestedPositionSize" DECIMAL(20,8);

-- CreateTable
CREATE TABLE "PaperAccount" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "balance" DECIMAL(20,8) NOT NULL DEFAULT 10000,
    "equity" DECIMAL(20,8) NOT NULL DEFAULT 10000,
    "totalProfit" DECIMAL(20,8) NOT NULL DEFAULT 0,
    "totalLoss" DECIMAL(20,8) NOT NULL DEFAULT 0,
    "winCount" INTEGER NOT NULL DEFAULT 0,
    "lossCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaperAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExchangeAccount" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "exchangeName" TEXT NOT NULL,
    "apiKeyEncrypted" TEXT NOT NULL,
    "apiSecretEncrypted" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExchangeAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BotSetting_userId_symbol_interval_key" ON "BotSetting"("userId", "symbol", "interval");

-- AddForeignKey
ALTER TABLE "PaperTrade" ADD CONSTRAINT "PaperTrade_signalId_fkey" FOREIGN KEY ("signalId") REFERENCES "Signal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaperTrade" ADD CONSTRAINT "PaperTrade_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaperTrade" ADD CONSTRAINT "PaperTrade_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PaperAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiAnalysisLog" ADD CONSTRAINT "AiAnalysisLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BotSetting" ADD CONSTRAINT "BotSetting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaperAccount" ADD CONSTRAINT "PaperAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExchangeAccount" ADD CONSTRAINT "ExchangeAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
