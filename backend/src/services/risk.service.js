function round(value, digits = 8) {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  return Number(Number(value).toFixed(digits));
}

function buildRiskPlan({ type, entryPrice, atr14, riskPercent = 1, accountBalance = 10000 }) {
  const entry = Number(entryPrice);
  const atr = Number(atr14 || entry * 0.005);
  const stopDistance = Math.max(atr * 1.5, entry * 0.002);

  const stopLoss = type === "BUY" ? entry - stopDistance : entry + stopDistance;
  const riskAmount = Math.abs(entry - stopLoss);
  const takeProfit = type === "BUY" ? entry + riskAmount * 2 : entry - riskAmount * 2;
  const rewardAmount = Math.abs(takeProfit - entry);
  const riskReward = rewardAmount / riskAmount;
  const accountRisk = Number(accountBalance) * (Number(riskPercent) / 100);
  const suggestedPositionSize = riskAmount > 0 ? accountRisk / riskAmount : 0;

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
