function round(value, digits = 8) {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  return Number(Number(value).toFixed(digits));
}

/**
 * Structure + Wilder ATR + Fee-Aware Adaptive Risk Planner
 * - Prevents ultra-tight stops that get eaten by spread/fees (>= 0.25% min stop distance)
 * - Uses swing low/high structure bounded by ATR so stops sit behind real liquidity
 * - Scales Take Profit target up to 2.5R in strong ADX trends
 */
function buildRiskPlan({
  type,
  entryPrice,
  atr14,
  adx14 = null,
  recentSwingLow = null,
  recentSwingHigh = null,
  riskPercent = 1,
  accountBalance = 10000
}) {
  const entry = Number(entryPrice);
  const atr = Number(atr14 || entry * 0.004);
  const minFeeSafeStop = entry * 0.0025; // >= 0.25% avoids exchange fee/noise stop-outs
  const maxVolatilityStop = Math.max(atr * 3.0, entry * 0.025);

  let stopDistance = Math.max(atr * 1.6, minFeeSafeStop);

  // Anchor behind recent swing structure when reasonable
  if (type === "BUY" && recentSwingLow && recentSwingLow < entry) {
    const structDist = entry - recentSwingLow + atr * 0.25;
    if (structDist >= minFeeSafeStop && structDist <= maxVolatilityStop) {
      stopDistance = structDist;
    }
  } else if (type === "SELL" && recentSwingHigh && recentSwingHigh > entry) {
    const structDist = recentSwingHigh - entry + atr * 0.25;
    if (structDist >= minFeeSafeStop && structDist <= maxVolatilityStop) {
      stopDistance = structDist;
    }
  }

  const stopLoss = type === "BUY" ? entry - stopDistance : entry + stopDistance;
  const riskAmount = Math.abs(entry - stopLoss);

  // Adaptive Reward-to-Risk: 2.5R in strong trends (ADX >= 25), 2.0R otherwise
  const targetMultiple = adx14 && adx14 >= 25 ? 2.5 : 2.0;
  const takeProfit =
    type === "BUY" ? entry + riskAmount * targetMultiple : entry - riskAmount * targetMultiple;
  const rewardAmount = Math.abs(takeProfit - entry);
  const riskReward = riskAmount > 0 ? rewardAmount / riskAmount : targetMultiple;

  const accountRisk = Number(accountBalance) * (Number(riskPercent) / 100);
  const rawSize = riskAmount > 0 ? accountRisk / riskAmount : 0;
  // Never allocate more than 25% of paper/account equity into a single position
  const maxAffordableSize = entry > 0 ? (Number(accountBalance) * 0.25) / entry : rawSize;
  const suggestedPositionSize = Math.min(rawSize, maxAffordableSize);

  return {
    entryPrice: round(entry),
    stopLoss: round(stopLoss),
    takeProfit: round(takeProfit),
    riskAmount: round(riskAmount),
    rewardAmount: round(rewardAmount),
    riskReward: round(riskReward, 4),
    suggestedPositionSize: round(suggestedPositionSize)
  };
}

module.exports = { buildRiskPlan };
