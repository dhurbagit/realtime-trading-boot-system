const { prisma } = require("../config/db");
const { buildRiskPlan } = require("./risk.service");

function hasAllCoreIndicators(indicators) {
  return Boolean(
    indicators.ema20 &&
      indicators.ema50 &&
      indicators.ema200 &&
      indicators.rsi14 !== null &&
      indicators.macdHistogram !== null &&
      indicators.volumeAverage &&
      indicators.atr14
  );
}

function getHigherTimeframeTrend(htfIndicators) {
  if (!htfIndicators?.ema20 || !htfIndicators?.ema50) return "UNKNOWN";
  const bullishEma =
    htfIndicators.ema20 > htfIndicators.ema50 &&
    (!htfIndicators.ema200 || htfIndicators.ema50 >= htfIndicators.ema200);
  const bearishEma =
    htfIndicators.ema20 < htfIndicators.ema50 &&
    (!htfIndicators.ema200 || htfIndicators.ema50 <= htfIndicators.ema200);

  if (bullishEma && htfIndicators.supertrendDirection !== "BEARISH") return "BULLISH";
  if (bearishEma && htfIndicators.supertrendDirection !== "BULLISH") return "BEARISH";
  return "MIXED";
}

/**
 * Adaptive Multi-Factor Quantitative Signal Scorer (0–100)
 * - In TRENDING regimes (ADX >= 20): Trend-Following Confluence (MTF + EMA/VWAP + Supertrend/DI + MACD/RSI + RVOL + Anti-Chase)
 * - In RANGING regimes (ADX < 20): Strict Mean-Reversion at Bollinger Edges + Extreme StochRSI (avoids trend whipsaw!)
 */
function scoreSignal({ type, close, latestVolume, indicators, riskPlan, higherTimeframeTrend }) {
  let confidence = 0;
  const reasons = [];
  const wantsBullish = type === "BUY";
  const regime = indicators.regime || "TRENDING";
  const atr = Number(indicators.atr14 || close * 0.004);

  // Anti-Chase Guard: do not chase candles already stretched > 2.5x ATR away from EMA20
  const distFromEma20 = Math.abs(close - Number(indicators.ema20));
  const isOverextended =
    (wantsBullish && close > indicators.ema20 && distFromEma20 > atr * 2.5) ||
    (!wantsBullish && close < indicators.ema20 && distFromEma20 > atr * 2.5);

  if (isOverextended) {
    return {
      confidence: 20,
      reasons: ["price overextended >2.5x ATR from EMA20 (anti-chase filter blocked entry)"]
    };
  }

  // RANGING / CHOPPY REGIME -> Mean-Reversion Algorithm
  if (regime === "RANGING") {
    const atEdge = wantsBullish
      ? indicators.bollingerLower && close <= indicators.bollingerLower * 1.0025
      : indicators.bollingerUpper && close >= indicators.bollingerUpper * 0.9975;
    if (atEdge) {
      confidence += 30;
      reasons.push(wantsBullish ? "mean-reversion at Lower Bollinger Band" : "mean-reversion at Upper Bollinger Band");
    }

    const rsiExtreme = wantsBullish ? indicators.rsi14 <= 34 : indicators.rsi14 >= 66;
    if (rsiExtreme) {
      confidence += 25;
      reasons.push(`Wilder RSI reversal zone (${indicators.rsi14})`);
    }

    const stochExtreme =
      indicators.stochRsi !== null &&
      (wantsBullish ? indicators.stochRsi <= 22 : indicators.stochRsi >= 78);
    if (stochExtreme) {
      confidence += 20;
      reasons.push(`StochRSI extreme (${indicators.stochRsi})`);
    }

    const macdTurning =
      indicators.macdPrevHistogram !== null &&
      (wantsBullish
        ? indicators.macdHistogram > indicators.macdPrevHistogram
        : indicators.macdHistogram < indicators.macdPrevHistogram);
    if (macdTurning) {
      confidence += 15;
      reasons.push("MACD momentum turning");
    }

    if (riskPlan.riskReward >= 2) {
      confidence += 10;
      reasons.push(`R:R ${riskPlan.riskReward}:1`);
    }

    return { confidence, reasons };
  }

  // TRENDING REGIME (ADX >= 20) -> Institutional Trend-Following Confluence
  const htfMatches = wantsBullish ? higherTimeframeTrend === "BULLISH" : higherTimeframeTrend === "BEARISH";
  if (htfMatches) {
    confidence += 20;
    reasons.push("higher-timeframe trend aligned");
  }

  const emaVwapAligned = wantsBullish
    ? close > indicators.ema20 &&
      indicators.ema20 > indicators.ema50 &&
      indicators.ema50 > indicators.ema200 &&
      (!indicators.vwap || close >= indicators.vwap)
    : close < indicators.ema20 &&
      indicators.ema20 < indicators.ema50 &&
      indicators.ema50 < indicators.ema200 &&
      (!indicators.vwap || close <= indicators.vwap);
  if (emaVwapAligned) {
    confidence += 20;
    reasons.push("EMA 20/50/200 & VWAP institutional alignment");
  }

  const supertrendDI = wantsBullish
    ? indicators.supertrendDirection === "BULLISH" &&
      (indicators.plusDI === null || indicators.plusDI > indicators.minusDI)
    : indicators.supertrendDirection === "BEARISH" &&
      (indicators.minusDI === null || indicators.minusDI > indicators.plusDI);
  if (supertrendDI) {
    confidence += 20;
    reasons.push(`Supertrend & ADX(${indicators.adx14 ?? "-"}) confirm direction`);
  }

  const rsiMomentum = wantsBullish
    ? indicators.rsi14 >= 46 && indicators.rsi14 <= 68
    : indicators.rsi14 >= 32 && indicators.rsi14 <= 54;
  const macdExpanding =
    (wantsBullish ? indicators.macdHistogram > 0 : indicators.macdHistogram < 0) &&
    (indicators.macdPrevHistogram === null ||
      (wantsBullish
        ? indicators.macdHistogram >= indicators.macdPrevHistogram
        : indicators.macdHistogram <= indicators.macdPrevHistogram));
  if (rsiMomentum && macdExpanding) {
    confidence += 15;
    reasons.push("Wilder RSI & expanding MACD histogram confirm momentum");
  }

  const rvol = indicators.relativeVolume ?? (indicators.volumeAverage ? Number(latestVolume) / Number(indicators.volumeAverage) : 0);
  if (rvol >= 1.15) {
    confidence += 15;
    reasons.push(`strong relative volume (${Number(rvol).toFixed(2)}x)`);
  }

  if (riskPlan.riskReward >= 2) {
    confidence += 10;
    reasons.push(`adaptive ${riskPlan.riskReward}:1 R:R`);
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

async function generateSignal({
  symbolId,
  interval,
  candle,
  indicators,
  higherTimeframeIndicators,
  accountBalance = 10000,
  riskPercent = 1
}) {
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
      reason: "Collecting enough live candle history to run full quantitative indicators."
    };
  }

  const higherTimeframeTrend = getHigherTimeframeTrend(higherTimeframeIndicators || indicators);

  const buyRisk = buildRiskPlan({
    type: "BUY",
    entryPrice: close,
    atr14: indicators.atr14,
    adx14: indicators.adx14,
    recentSwingLow: indicators.recentSwingLow,
    recentSwingHigh: indicators.recentSwingHigh,
    riskPercent,
    accountBalance
  });
  const sellRisk = buildRiskPlan({
    type: "SELL",
    entryPrice: close,
    atr14: indicators.atr14,
    adx14: indicators.adx14,
    recentSwingLow: indicators.recentSwingLow,
    recentSwingHigh: indicators.recentSwingHigh,
    riskPercent,
    accountBalance
  });

  const buyScore = scoreSignal({
    type: "BUY",
    close,
    latestVolume: candle.volume,
    indicators,
    riskPlan: buyRisk,
    higherTimeframeTrend
  });
  const sellScore = scoreSignal({
    type: "SELL",
    close,
    latestVolume: candle.volume,
    indicators,
    riskPlan: sellRisk,
    higherTimeframeTrend
  });

  const buyQualified = buyScore.confidence >= 70;
  const sellQualified = sellScore.confidence >= 70;
  const selectedType =
    buyQualified && buyScore.confidence >= sellScore.confidence
      ? "BUY"
      : sellQualified
      ? "SELL"
      : "HOLD";
  const selectedRisk = selectedType === "BUY" ? buyRisk : selectedType === "SELL" ? sellRisk : {};
  const selectedScore =
    selectedType === "BUY"
      ? buyScore
      : selectedType === "SELL"
      ? sellScore
      : { confidence: Math.max(buyScore.confidence, sellScore.confidence), reasons: [] };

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
      reason: `Regime: ${indicators.regime || "MIXED"} (ADX ${indicators.adx14 ?? "-"}, HTF ${higherTimeframeTrend}). Waiting for >=70% quant confluence.`
    };
  }

  return {
    type: selectedType,
    strength: selectedScore.confidence >= 85 ? "STRONG" : "MEDIUM",
    confidence: selectedScore.confidence,
    ...selectedRisk,
    reason: `[${indicators.regime || "TREND"}] ${selectedScore.reasons.join(", ")}`
  };
}

module.exports = { generateSignal };
