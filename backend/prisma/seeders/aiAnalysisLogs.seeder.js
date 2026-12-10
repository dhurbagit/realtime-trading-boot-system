async function seedAiAnalysisLogs(prisma, usersByRole, seededSignals) {
  const specs = [
    {
      role: "ADMIN",
      symbol: "BTCUSDT",
      prompt: "[SEED] Explain BTCUSDT 1m STRONG BUY signal and risk profile.",
      response:
        "BTCUSDT triggered a high-confidence BUY setup (90/100) supported by bullish EMA alignment (EMA20 > EMA50 > EMA200), positive MACD histogram, and above-average volume. Risk warning: paper-trading only; invalidate if price closes below 88,180 stop loss."
    },
    {
      role: "PRO_TRADER",
      symbol: "SOLUSDT",
      prompt: "[SEED] Explain SOLUSDT 15m MEDIUM SELL signal and invalidation level.",
      response:
        "SOLUSDT shows short-term bearish momentum below EMA20 with negative MACD histogram (78/100 confidence) and a 1:2 risk-reward target at 173.40. Invalidation occurs above 182.40. No profit is guaranteed."
    },
    {
      role: "TRADER",
      symbol: "ETHUSDT",
      prompt: "[SEED] Explain ETHUSDT 5m STRONG BUY signal for a beginner.",
      response:
        "ETHUSDT moved above key moving averages with RSI in a healthy bullish zone (58) and strong volume confirmation. Stop loss is set at 3,120 and take profit at 3,255 (1:2 R:R). Always verify risk sizing in paper mode."
    }
  ];

  let createdCount = 0;

  for (const spec of specs) {
    const user = usersByRole[spec.role];
    const signal = seededSignals.find((s) => s.symbol?.name === spec.symbol);
    if (!user || !signal) continue;

    const existing = await prisma.aiAnalysisLog.findFirst({
      where: { userId: user.id, signalId: signal.id, prompt: spec.prompt }
    });
    if (existing) continue;

    await prisma.aiAnalysisLog.create({
      data: {
        signalId: signal.id,
        userId: user.id,
        prompt: spec.prompt,
        response: spec.response
      }
    });

    createdCount += 1;
  }

  return { createdCount };
}

module.exports = { seedAiAnalysisLogs };
