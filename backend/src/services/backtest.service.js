const { calculateIndicators } = require("./indicator.service");
const { buildRiskPlan } = require("./risk.service");
const { fetchHistoricalCandles } = require("./binance.service");

function calculateDrawdown(equityCurve) {
  let peak = equityCurve[0] || 10000;
  let maxDrawdown = 0;

  equityCurve.forEach((equity) => {
    peak = Math.max(peak, equity);
    maxDrawdown = Math.max(maxDrawdown, peak - equity);
  });

  return Number(maxDrawdown.toFixed(2));
}

async function runBacktest({ symbol = "BTCUSDT", interval = "1m", limit = 500, strategy = "advanced-ema-rsi-macd" }) {
  const candles = await fetchHistoricalCandles({ symbol, interval, limit: Number(limit || 500), store: false });
  let balance = 10000;
  const trades = [];
  const equityCurve = [balance];

  for (let index = 220; index < candles.length; index += 1) {
    const history = candles.slice(0, index + 1);
    const indicators = calculateIndicators(history);
    if (!indicators.ema20 || !indicators.ema50 || !indicators.ema200 || !indicators.rsi14 || indicators.macdHistogram === null) continue;

    const candle = candles[index];
    const close = Number(candle.close);
    const volumeOk = Number(candle.volume) > Number(indicators.volumeAverage || 0);
    const buy = close > indicators.ema20 && indicators.ema20 > indicators.ema50 && indicators.ema50 > indicators.ema200 && indicators.rsi14 >= 45 && indicators.rsi14 <= 70 && indicators.macdHistogram > 0 && volumeOk;
    const sell = close < indicators.ema20 && indicators.ema20 < indicators.ema50 && indicators.ema50 < indicators.ema200 && indicators.rsi14 >= 30 && indicators.rsi14 <= 55 && indicators.macdHistogram < 0 && volumeOk;
    if (!buy && !sell) continue;

    const type = buy ? "BUY" : "SELL";
    const riskPlan = buildRiskPlan({ type, entryPrice: close, atr14: indicators.atr14, accountBalance: balance, riskPercent: 1 });
    const nextCandles = candles.slice(index + 1, Math.min(index + 21, candles.length));
    let exitPrice = Number(nextCandles.at(-1)?.close || close);
    let result = "TIME_EXIT";

    for (const next of nextCandles) {
      if (type === "BUY" && Number(next.low) <= riskPlan.stopLoss) {
        exitPrice = riskPlan.stopLoss;
        result = "LOSS";
        break;
      }
      if (type === "BUY" && Number(next.high) >= riskPlan.takeProfit) {
        exitPrice = riskPlan.takeProfit;
        result = "WIN";
        break;
      }
      if (type === "SELL" && Number(next.high) >= riskPlan.stopLoss) {
        exitPrice = riskPlan.stopLoss;
        result = "LOSS";
        break;
      }
      if (type === "SELL" && Number(next.low) <= riskPlan.takeProfit) {
        exitPrice = riskPlan.takeProfit;
        result = "WIN";
        break;
      }
    }

    const quantity = riskPlan.suggestedPositionSize || 0.001;
    const profitLoss = type === "BUY" ? (exitPrice - close) * quantity : (close - exitPrice) * quantity;
    balance += profitLoss;
    equityCurve.push(balance);
    trades.push({ type, entryPrice: close, exitPrice, profitLoss, result, riskReward: riskPlan.riskReward });
  }

  const wins = trades.filter((trade) => trade.profitLoss > 0);
  const losses = trades.filter((trade) => trade.profitLoss < 0);

  return {
    totalTrades: trades.length,
    winRate: trades.length ? Number(((wins.length / trades.length) * 100).toFixed(2)) : 0,
    profitLoss: Number((balance - 10000).toFixed(2)),
    maxDrawdown: calculateDrawdown(equityCurve),
    averageProfit: wins.length ? Number((wins.reduce((sum, trade) => sum + trade.profitLoss, 0) / wins.length).toFixed(2)) : 0,
    averageLoss: losses.length ? Number((losses.reduce((sum, trade) => sum + trade.profitLoss, 0) / losses.length).toFixed(2)) : 0,
    strategySummary: `${strategy} on ${symbol} ${interval} using ${candles.length} candles.`,
    trades: trades.slice(-50)
  };
}

module.exports = { runBacktest };
