function round(value, digits = 8) {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  return Number(Number(value).toFixed(digits));
}

function calculateEMA(values, period) {
  if (values.length < period) return null;

  const multiplier = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;

  for (let index = period; index < values.length; index += 1) {
    ema = (values[index] - ema) * multiplier + ema;
  }

  return round(ema);
}

function calculateRSI(values, period = 14) {
  if (values.length <= period) return null;

  let gains = 0;
  let losses = 0;

  for (let index = values.length - period; index < values.length; index += 1) {
    const change = values[index] - values[index - 1];
    if (change >= 0) gains += change;
    else losses += Math.abs(change);
  }

  const averageLoss = losses / period;
  if (averageLoss === 0) return 100;

  const relativeStrength = (gains / period) / averageLoss;
  return round(100 - 100 / (1 + relativeStrength), 4);
}

function calculateMACD(values) {
  if (values.length < 35) {
    return { macd: null, macdSignal: null, macdHistogram: null };
  }

  const macdValues = [];
  for (let index = 26; index <= values.length; index += 1) {
    const slice = values.slice(0, index);
    const ema12 = calculateEMA(slice, 12);
    const ema26 = calculateEMA(slice, 26);
    if (ema12 !== null && ema26 !== null) macdValues.push(ema12 - ema26);
  }

  const macd = macdValues.at(-1) ?? null;
  const macdSignal = calculateEMA(macdValues, 9);
  const macdHistogram = macd !== null && macdSignal !== null ? macd - macdSignal : null;

  return {
    macd: round(macd),
    macdSignal: round(macdSignal),
    macdHistogram: round(macdHistogram)
  };
}

function calculateATR(candles, period = 14) {
  if (candles.length <= period) return null;

  const trueRanges = [];
  for (let index = candles.length - period; index < candles.length; index += 1) {
    const candle = candles[index];
    const previous = candles[index - 1];
    const high = Number(candle.high);
    const low = Number(candle.low);
    const previousClose = Number(previous.close);

    trueRanges.push(Math.max(high - low, Math.abs(high - previousClose), Math.abs(low - previousClose)));
  }

  return round(trueRanges.reduce((sum, value) => sum + value, 0) / period);
}

function calculateBollinger(values, period = 20) {
  if (values.length < period) {
    return { bollingerUpper: null, bollingerMiddle: null, bollingerLower: null };
  }

  const slice = values.slice(-period);
  const middle = slice.reduce((sum, value) => sum + value, 0) / period;
  const variance = slice.reduce((sum, value) => sum + (value - middle) ** 2, 0) / period;
  const standardDeviation = Math.sqrt(variance);

  return {
    bollingerUpper: round(middle + 2 * standardDeviation),
    bollingerMiddle: round(middle),
    bollingerLower: round(middle - 2 * standardDeviation)
  };
}

function calculateVolumeAverage(candles, period = 20) {
  if (candles.length < period) return null;
  const volumes = candles.slice(-period).map((candle) => Number(candle.volume));
  return round(volumes.reduce((sum, value) => sum + value, 0) / period);
}

function calculateIndicators(candles) {
  const closes = candles.map((candle) => Number(candle.close));
  const macd = calculateMACD(closes);
  const bollinger = calculateBollinger(closes, 20);

  return {
    ema20: calculateEMA(closes, 20),
    ema50: calculateEMA(closes, 50),
    ema200: calculateEMA(closes, 200),
    rsi14: calculateRSI(closes, 14),
    ...macd,
    atr14: calculateATR(candles, 14),
    ...bollinger,
    volumeAverage: calculateVolumeAverage(candles, 20)
  };
}

module.exports = {
  calculateEMA,
  calculateRSI,
  calculateMACD,
  calculateATR,
  calculateBollinger,
  calculateVolumeAverage,
  calculateIndicators
};
