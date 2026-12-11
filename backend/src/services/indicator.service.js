function round(value, digits = 8) {
  if (value === null || value === undefined || Number.isNaN(value) || !Number.isFinite(value)) return null;
  return Number(Number(value).toFixed(digits));
}

function calculateEMASeries(values, period) {
  if (values.length < period) return [];
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((sum, v) => sum + v, 0) / period;
  const series = new Array(values.length).fill(null);
  series[period - 1] = ema;

  for (let i = period; i < values.length; i += 1) {
    ema = (values[i] - ema) * k + ema;
    series[i] = ema;
  }
  return series;
}

function calculateEMA(values, period) {
  const series = calculateEMASeries(values, period);
  const last = series.length ? series[series.length - 1] : null;
  return round(last);
}

// Wilder's Smoothed RSI (matches TradingView's ta.rsi)
function calculateRSISeries(values, period = 14) {
  if (values.length <= period) return [];
  const series = new Array(values.length).fill(null);

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i += 1) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  series[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < values.length; i += 1) {
    const diff = values[i] - values[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    series[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }

  return series;
}

function calculateRSI(values, period = 14) {
  const series = calculateRSISeries(values, period);
  const last = series.length ? series[series.length - 1] : null;
  return round(last, 4);
}

// Stochastic RSI (spots exact pullback timing inside trends)
function calculateStochRSI(values, rsiPeriod = 14, stochPeriod = 14) {
  const rsiSeries = calculateRSISeries(values, rsiPeriod).filter((v) => v !== null);
  if (rsiSeries.length < stochPeriod) return null;

  const recent = rsiSeries.slice(-stochPeriod);
  const minRsi = Math.min(...recent);
  const maxRsi = Math.max(...recent);
  if (maxRsi === minRsi) return 50;
  const current = recent[recent.length - 1];
  return round(((current - minRsi) / (maxRsi - minRsi)) * 100, 2);
}

// Fast O(n) MACD (12, 26, 9) + histogram momentum slope
function calculateMACD(values) {
  if (values.length < 35) {
    return { macd: null, macdSignal: null, macdHistogram: null, macdPrevHistogram: null };
  }

  const ema12 = calculateEMASeries(values, 12);
  const ema26 = calculateEMASeries(values, 26);
  const macdLine = [];
  for (let i = 0; i < values.length; i += 1) {
    if (ema12[i] !== null && ema26[i] !== null) {
      macdLine.push(ema12[i] - ema26[i]);
    }
  }

  const signalSeries = calculateEMASeries(macdLine, 9);
  const macd = macdLine.at(-1) ?? null;
  const macdSignal = signalSeries.at(-1) ?? null;
  const macdHistogram = macd !== null && macdSignal !== null ? macd - macdSignal : null;

  const prevMacd = macdLine.length >= 2 ? macdLine[macdLine.length - 2] : null;
  const prevSig = signalSeries.length >= 2 ? signalSeries[signalSeries.length - 2] : null;
  const macdPrevHistogram = prevMacd !== null && prevSig !== null ? prevMacd - prevSig : null;

  return {
    macd: round(macd),
    macdSignal: round(macdSignal),
    macdHistogram: round(macdHistogram),
    macdPrevHistogram: round(macdPrevHistogram)
  };
}

// Wilder's Smoothed ATR (matches TradingView's ta.atr)
function calculateATR(candles, period = 14) {
  if (candles.length <= period) return null;

  const trueRanges = [];
  for (let i = 1; i < candles.length; i += 1) {
    const high = Number(candles[i].high);
    const low = Number(candles[i].low);
    const prevClose = Number(candles[i - 1].close);
    trueRanges.push(Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose)));
  }

  if (trueRanges.length < period) return null;
  let atr = trueRanges.slice(0, period).reduce((sum, v) => sum + v, 0) / period;
  for (let i = period; i < trueRanges.length; i += 1) {
    atr = (atr * (period - 1) + trueRanges[i]) / period;
  }

  return round(atr);
}

// ADX 14 + +DI / -DI (Market Regime Detector: Trending vs Ranging/Choppy)
function calculateADX(candles, period = 14) {
  if (candles.length < period * 2 + 1) {
    return { adx14: null, plusDI: null, minusDI: null, regime: "UNKNOWN" };
  }

  const trList = [];
  const plusDM = [];
  const minusDM = [];

  for (let i = 1; i < candles.length; i += 1) {
    const high = Number(candles[i].high);
    const low = Number(candles[i].low);
    const prevHigh = Number(candles[i - 1].high);
    const prevLow = Number(candles[i - 1].low);
    const prevClose = Number(candles[i - 1].close);

    trList.push(Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose)));

    const upMove = high - prevHigh;
    const downMove = prevLow - low;
    plusDM.push(upMove > downMove && upMove > 0 ? upMove : 0);
    minusDM.push(downMove > upMove && downMove > 0 ? downMove : 0);
  }

  let smoothedTR = trList.slice(0, period).reduce((s, v) => s + v, 0);
  let smoothedPlus = plusDM.slice(0, period).reduce((s, v) => s + v, 0);
  let smoothedMinus = minusDM.slice(0, period).reduce((s, v) => s + v, 0);

  const dxValues = [];
  let lastPlusDI = 0;
  let lastMinusDI = 0;

  for (let i = period; i < trList.length; i += 1) {
    smoothedTR = smoothedTR - smoothedTR / period + trList[i];
    smoothedPlus = smoothedPlus - smoothedPlus / period + plusDM[i];
    smoothedMinus = smoothedMinus - smoothedMinus / period + minusDM[i];

    lastPlusDI = smoothedTR > 0 ? (100 * smoothedPlus) / smoothedTR : 0;
    lastMinusDI = smoothedTR > 0 ? (100 * smoothedMinus) / smoothedTR : 0;
    const diSum = lastPlusDI + lastMinusDI;
    const dx = diSum > 0 ? (100 * Math.abs(lastPlusDI - lastMinusDI)) / diSum : 0;
    dxValues.push(dx);
  }

  if (dxValues.length < period) {
    return { adx14: null, plusDI: round(lastPlusDI, 2), minusDI: round(lastMinusDI, 2), regime: "UNKNOWN" };
  }

  let adx = dxValues.slice(0, period).reduce((s, v) => s + v, 0) / period;
  for (let i = period; i < dxValues.length; i += 1) {
    adx = (adx * (period - 1) + dxValues[i]) / period;
  }

  const regime = adx >= 25 ? "STRONG_TREND" : adx >= 20 ? "TRENDING" : "RANGING";

  return {
    adx14: round(adx, 2),
    plusDI: round(lastPlusDI, 2),
    minusDI: round(lastMinusDI, 2),
    regime
  };
}

// Rolling Session VWAP (Institutional fair-value anchor)
function calculateVWAP(candles, lookback = 60) {
  if (!candles.length) return null;
  const slice = candles.slice(-lookback);
  let pvSum = 0;
  let volSum = 0;
  for (const c of slice) {
    const typicalPrice = (Number(c.high) + Number(c.low) + Number(c.close)) / 3;
    const vol = Number(c.volume || 0);
    pvSum += typicalPrice * vol;
    volSum += vol;
  }
  return volSum > 0 ? round(pvSum / volSum) : null;
}

// Supertrend (ATR-based directional trend filter & dynamic trailing stop)
function calculateSupertrend(candles, period = 10, multiplier = 3) {
  if (candles.length < period + 5) {
    return { supertrend: null, supertrendDirection: "NEUTRAL" };
  }

  const slice = candles.slice(-Math.min(candles.length, 100));
  const atr = calculateATR(slice, period);
  if (!atr) return { supertrend: null, supertrendDirection: "NEUTRAL" };

  let upperBand = null;
  let lowerBand = null;
  let direction = "BULLISH";
  let stValue = null;

  for (let i = period; i < slice.length; i += 1) {
    const c = slice[i];
    const prev = slice[i - 1];
    const hl2 = (Number(c.high) + Number(c.low)) / 2;
    const basicUpper = hl2 + multiplier * atr;
    const basicLower = hl2 - multiplier * atr;

    upperBand =
      upperBand === null || basicUpper < upperBand || Number(prev.close) > upperBand
        ? basicUpper
        : upperBand;
    lowerBand =
      lowerBand === null || basicLower > lowerBand || Number(prev.close) < lowerBand
        ? basicLower
        : lowerBand;

    if (direction === "BULLISH" && Number(c.close) < lowerBand) {
      direction = "BEARISH";
    } else if (direction === "BEARISH" && Number(c.close) > upperBand) {
      direction = "BULLISH";
    }

    stValue = direction === "BULLISH" ? lowerBand : upperBand;
  }

  return {
    supertrend: round(stValue),
    supertrendDirection: direction
  };
}

function calculateBollinger(values, period = 20) {
  if (values.length < period) {
    return {
      bollingerUpper: null,
      bollingerMiddle: null,
      bollingerLower: null,
      bollingerWidthPct: null,
      bollingerSqueeze: false
    };
  }

  const slice = values.slice(-period);
  const middle = slice.reduce((sum, value) => sum + value, 0) / period;
  const variance = slice.reduce((sum, value) => sum + (value - middle) ** 2, 0) / period;
  const standardDeviation = Math.sqrt(variance);
  const upper = middle + 2 * standardDeviation;
  const lower = middle - 2 * standardDeviation;
  const widthPct = middle > 0 ? ((upper - lower) / middle) * 100 : null;

  return {
    bollingerUpper: round(upper),
    bollingerMiddle: round(middle),
    bollingerLower: round(lower),
    bollingerWidthPct: round(widthPct, 4),
    bollingerSqueeze: widthPct !== null ? widthPct < 0.65 : false
  };
}

function calculateVolumeAverage(candles, period = 20) {
  if (candles.length < period) return null;
  const volumes = candles.slice(-period).map((candle) => Number(candle.volume));
  return round(volumes.reduce((sum, value) => sum + value, 0) / period);
}

function calculateSwingLevels(candles, lookback = 12) {
  if (!candles.length) return { recentSwingLow: null, recentSwingHigh: null };
  const slice = candles.slice(-lookback);
  return {
    recentSwingLow: round(Math.min(...slice.map((c) => Number(c.low)))),
    recentSwingHigh: round(Math.max(...slice.map((c) => Number(c.high))))
  };
}

function calculateIndicators(candles) {
  const closes = candles.map((candle) => Number(candle.close));
  const latest = candles.at(-1);
  const latestClose = latest ? Number(latest.close) : null;
  const latestVol = latest ? Number(latest.volume || 0) : 0;

  const macd = calculateMACD(closes);
  const bollinger = calculateBollinger(closes, 20);
  const atr14 = calculateATR(candles, 14);
  const adx = calculateADX(candles, 14);
  const supertrend = calculateSupertrend(candles, 10, 3);
  const volumeAverage = calculateVolumeAverage(candles, 20);
  const swings = calculateSwingLevels(candles, 12);

  return {
    ema20: calculateEMA(closes, 20),
    ema50: calculateEMA(closes, 50),
    ema200: calculateEMA(closes, 200),
    rsi14: calculateRSI(closes, 14),
    stochRsi: calculateStochRSI(closes, 14, 14),
    ...macd,
    atr14,
    atrPercent: atr14 && latestClose ? round((atr14 / latestClose) * 100, 4) : null,
    vwap: calculateVWAP(candles, 60),
    ...adx,
    ...supertrend,
    ...bollinger,
    volumeAverage,
    relativeVolume: volumeAverage && volumeAverage > 0 ? round(latestVol / volumeAverage, 2) : null,
    ...swings
  };
}

module.exports = {
  calculateEMA,
  calculateRSI,
  calculateStochRSI,
  calculateMACD,
  calculateATR,
  calculateADX,
  calculateVWAP,
  calculateSupertrend,
  calculateBollinger,
  calculateVolumeAverage,
  calculateIndicators
};
