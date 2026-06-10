const { prisma } = require("../config/db");

function buildPrompt(signal) {
  return `Explain this paper-trading signal for a beginner.
Symbol: ${signal.symbol?.name}
Interval: ${signal.interval}
Signal: ${signal.type}
Confidence: ${signal.confidence}
Entry: ${signal.entryPrice}
Stop loss: ${signal.stopLoss}
Take profit: ${signal.takeProfit}
Risk reward: ${signal.riskReward}
Reason: ${signal.reason}

Rules:
- Do not guarantee profit.
- Do not place or recommend automatic real-money trades.
- Include a risk warning and invalidation condition.`;
}

async function explainSignal(signalId, userId = null) {
  const signal = await prisma.signal.findUnique({
    where: { id: Number(signalId) },
    include: { symbol: true }
  });
  if (!signal) throw new Error("Signal not found");

  const prompt = buildPrompt(signal);
  let response = "AI explanation is not enabled because OPENAI_API_KEY is missing. Risk warning: paper-trading signals can be wrong and never guarantee profit.";

  if (process.env.OPENAI_API_KEY) {
    const aiResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        input: prompt
      })
    });

    if (!aiResponse.ok) throw new Error(`OpenAI request failed with ${aiResponse.status}`);
    const data = await aiResponse.json();
    response = data.output_text || response;
  }

  return prisma.aiAnalysisLog.create({
    data: {
      signalId: signal.id,
      userId,
      prompt,
      response
    }
  });
}

module.exports = { explainSignal };
