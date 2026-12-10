const { prisma } = require("../config/db");
const { runGeminiInteraction, getGeminiStatus } = require("./gemini.service");

function buildPrompt(signal) {
  return `Explain this paper-trading signal in friendly, easy-to-understand terms for a trader:
Symbol: ${signal.symbol?.name || "UNKNOWN"}
Interval: ${signal.interval}
Signal: ${signal.type} (${signal.strength})
Confidence: ${signal.confidence}%
Entry Price: ${signal.entryPrice}
Stop Loss: ${signal.stopLoss ?? "N/A"}
Take Profit: ${signal.takeProfit ?? "N/A"}
Risk Reward: ${signal.riskReward ?? "N/A"}
Suggested Position Size: ${signal.suggestedPositionSize ?? "N/A"}
Trigger Reason: ${signal.reason}

Structure your answer clearly with:
1. What this signal means in plain English
2. Why the indicators triggered it
3. Risk & invalidation level (what breaks the setup)
4. Friendly paper-trading reminder (do not guarantee profit or recommend real-money auto-trading).`;
}

async function explainSignal(signalId, userId = null) {
  const signal = await prisma.signal.findUnique({
    where: { id: Number(signalId) },
    include: { symbol: true }
  });
  if (!signal) throw new Error("Signal not found");

  const prompt = buildPrompt(signal);
  const status = getGeminiStatus();
  let response =
    "Gemini AI is not configured yet because GEMINI_API_KEY is missing. Risk warning: paper-trading signals can be wrong and never guarantee profit.";
  let modelUsed = null;

  if (status.configured) {
    const aiResult = await runGeminiInteraction({ input: prompt });
    response = aiResult.text;
    modelUsed = aiResult.model;
  }

  const savedLog = await prisma.aiAnalysisLog.create({
    data: {
      signalId: signal.id,
      userId,
      prompt,
      response
    }
  });

  return {
    ...savedLog,
    model: modelUsed
  };
}

module.exports = { explainSignal };
