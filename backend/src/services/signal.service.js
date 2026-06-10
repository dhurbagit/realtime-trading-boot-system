const { prisma } = require("../config/db");
const { buildRiskPlan } = require("./risk.service");

function hasAllCoreIndicators(indicators) {
  return Boolean(
    indicators.ema20 &&
      indicators.ema50 &&
      indicators.ema200 &&
      indicators.rsi14 &&
      indicators.macdHistogram !== null &&
      indicators.volumeAverage &&
      indicators.atr14
  );
}

function getHigherTimeframeTrend(indicators, requestedTrend) {
  if (!indicators.ema20 || !indicators.ema50 || !indicators.ema200) return "UNKNOWN";
  const bullish = indicators.ema20 > indicators.ema50 && indicators.ema50 > indicators.ema200;
  const bearish = indicators.ema20 < indicators.ema50 && indicators.ema50 < indicators.ema200;
  if (requestedTrend === "BULLISH" && bullish) return "BULLISH";
  if (requestedTrend === "BEARISH" && bearish) return "BEARISH";
  if (bullish) return "BULLISH";
  if (bearish) return "BEARISH";
  return "MIXED";
}

function scoreSignal({ type, close, latestVolume, indicators, riskPlan, higherTimeframeTrend }) {
  let confidence = 0;
  const reasons = [];
  const wantsBullish = type === "BUY";

  const trendMatch = wantsBullish ? higherTimeframeTrend === "BULLISH" : higherTimeframeTrend === "BEARISH";
  if (trendMatch) {
    confidence += 25;
    reasons.push("higher timeframe trend matches");
  }

  const emaAligned = wantsBullish
    ? close > indicators.ema20 && indicators.ema20 > indicators.ema50 && indicators.ema50 > indicators.ema200
    : close < indicators.ema20 && indicators.ema20 < indicators.ema50 && indicators.ema50 < indicators.ema200;
  if (emaAligned) {
    confidence += 20;
    reasons.push("EMA alignment confirms trend");
  }

  const rsiValid = wantsBullish
    ? indicators.rsi14 >= 45 && indicators.rsi14 <= 70
    : indicators.rsi14 >= 30 && indicators.rsi14 <= 55;
  if (rsiValid) {
    confidence += 15;
    reasons.push("RSI is in valid range");
  }

  const macdValid = wantsBullish ? indicators.macdHistogram > 0 : indicators.macdHistogram < 0;
  if (macdValid) {
    confidence += 15;
    reasons.push("MACD histogram confirms momentum");
  }

  const volumeValid = Number(latestVolume) > Number(indicators.volumeAverage);
  if (volumeValid) {
    confidence += 15;
    reasons.push("volume is above average");
  }

  if (riskPlan.riskReward >= 2) {
    confidence += 10;
    reasons.push("risk reward is at least 1:2");
  }

  return { confidence, reasons };
}

async function shouldPreventDuplicate({ symbolId, interval, type, entryPrice }) {
  const lastSignal = await prisma.signal.findFirst({
    where: { symbolId, interval, type: { in: ["BUY", "SELL"] } },
    orderBy: { createdAt: "desc" }
  });

  if (!lastSignal || lastSignal.type !== type) return false;

  const lastEntry = Number(lastSignal.entryPrice);
  const movedPercent = Math.abs(Number(entryPrice) - lastEntry) / lastEntry;
  return movedPercent < 0.003;
}

async function generateSignal({ symbolId, interval, candle, indicators, higherTimeframeIndicators, accountBalance = 10000, riskPercent = 1 }) {
  const close = Number(candle.close);

  if (!hasAllCoreIndicators(indicators)) {
    return {
      type: "HOLD",
      strength: "WEAK",
      confidence: 0,
      entryPrice: close,
      stopLoss: null,
      takeProfit: null,
      riskAmount: null,
      rewardAmount: null,
      riskReward: null,
      reason: "Waiting for enough candle history to calculate all strategy indicators."
    };
  }

  const bullishTrend = getHigherTimeframeTrend(higherTimeframeIndicators || indicators, "BULLISH");
  const bearishTrend = getHigherTimeframeTrend(higherTimeframeIndicators || indicators, "BEARISH");

  const buyRisk = buildRiskPlan({ type: "BUY", entryPrice: close, atr14: indicators.atr14, riskPercent, accountBalance });
  const sellRisk = buildRiskPlan({ type: "SELL", entryPrice: close, atr14: indicators.atr14, riskPercent, accountBalance });

  const buyScore = scoreSignal({
    type: "BUY",
    close,
    latestVolume: candle.volume,
    indicators,
    riskPlan: buyRisk,
    higherTimeframeTrend: bullishTrend
  });
  const sellScore = scoreSignal({
    type: "SELL",
    close,
    latestVolume: candle.volume,
    indicators,
    riskPlan: sellRisk,
    higherTimeframeTrend: bearishTrend
  });

  const buyQualified = buyScore.confidence >= 70;
  const sellQualified = sellScore.confidence >= 70;
  const selectedType = buyQualified && buyScore.confidence >= sellScore.confidence ? "BUY" : sellQualified ? "SELL" : "HOLD";
  const selectedRisk = selectedType === "BUY" ? buyRisk : selectedType === "SELL" ? sellRisk : {};
  const selectedScore = selectedType === "BUY" ? buyScore : selectedType === "SELL" ? sellScore : { confidence: Math.max(buyScore.confidence, sellScore.confidence), reasons: [] };

  if (selectedType !== "HOLD" && (await shouldPreventDuplicate({ symbolId, interval, type: selectedType, entryPrice: close }))) {
    return {
      type: "HOLD",
      strength: "WEAK",
      confidence: selectedScore.confidence,
      entryPrice: close,
      stopLoss: null,
      takeProfit: null,
      riskAmount: null,
      rewardAmount: null,
      riskReward: null,
      reason: `Duplicate ${selectedType} signal skipped because price has not moved meaningfully.`
    };
  }

  if (selectedType === "HOLD") {
    return {
      type: "HOLD",
      strength: "WEAK",
      confidence: selectedScore.confidence,
      entryPrice: close,
      stopLoss: null,
      takeProfit: null,
      riskAmount: null,
      rewardAmount: null,
      riskReward: null,
      reason: "Conditions are weak or mixed. Confidence is below 70."
    };
  }

  return {
    type: selectedType,
    strength: selectedScore.confidence >= 85 ? "STRONG" : "MEDIUM",
    confidence: selectedScore.confidence,
    ...selectedRisk,
    reason: selectedScore.reasons.join(", ")
  };
}

module.exports = { generateSignal };
