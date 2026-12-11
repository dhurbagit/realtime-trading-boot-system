function calcEMASeries(values, period) {
  if (values.length < period) return [];
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((s, v) => s + v, 0) / period;
  const out = new Array(values.length).fill(null);
  out[period - 1] = ema;
  for (let i = period; i < values.length; i += 1) {
    ema = (values[i] - ema) * k + ema;
    out[i] = ema;
  }
  return out;
}

function calcWilderRSISeries(values, period = 14) {
  if (values.length <= period) return [];
  const out = new Array(values.length).fill(null);
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i += 1) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  let avgG = gains / period;
  let avgL = losses / period;
  out[period] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);

  for (let i = period + 1; i < values.length; i += 1) {
    const diff = values[i] - values[i - 1];
    avgG = (avgG * (period - 1) + (diff > 0 ? diff : 0)) / period;
    avgL = (avgL * (period - 1) + (diff < 0 ? Math.abs(diff) : 0)) / period;
    out[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  }
  return out;
}

function calcWilderATR(candles, period = 14) {
  if (candles.length <= period) return null;
  const trs = [];
  for (let i = 1; i < candles.length; i += 1) {
    const h = Number(candles[i].high);
    const l = Number(candles[i].low);
    const pc = Number(candles[i - 1].close);
    trs.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
  }
  let atr = trs.slice(0, period).reduce((s, v) => s + v, 0) / period;
  for (let i = period; i < trs.length; i += 1) {
    atr = (atr * (period - 1) + trs[i]) / period;
  }
  return atr;
}

function calcADX(candles, period = 14) {
  if (candles.length < period * 2 + 1) return { adx: null, plusDI: null, minusDI: null, regime: "LOADING" };
  const trs = [];
  const pDM = [];
  const mDM = [];
  for (let i = 1; i < candles.length; i += 1) {
    const h = Number(candles[i].high);
    const l = Number(candles[i].low);
    const ph = Number(candles[i - 1].high);
    const pl = Number(candles[i - 1].low);
    const pc = Number(candles[i - 1].close);
    trs.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
    const up = h - ph;
    const dn = pl - l;
    pDM.push(up > dn && up > 0 ? up : 0);
    mDM.push(dn > up && dn > 0 ? dn : 0);
  }
  let sTR = trs.slice(0, period).reduce((s, v) => s + v, 0);
  let sP = pDM.slice(0, period).reduce((s, v) => s + v, 0);
  let sM = mDM.slice(0, period).reduce((s, v) => s + v, 0);
  const dx = [];
  let plusDI = 0;
  let minusDI = 0;
  for (let i = period; i < trs.length; i += 1) {
    sTR = sTR - sTR / period + trs[i];
    sP = sP - sP / period + pDM[i];
    sM = sM - sM / period + mDM[i];
    plusDI = sTR > 0 ? (100 * sP) / sTR : 0;
    minusDI = sTR > 0 ? (100 * sM) / sTR : 0;
    dx.push(plusDI + minusDI > 0 ? (100 * Math.abs(plusDI - minusDI)) / (plusDI + minusDI) : 0);
  }
  if (dx.length < period) return { adx: null, plusDI, minusDI, regime: "LOADING" };
  let adx = dx.slice(0, period).reduce((s, v) => s + v, 0) / period;
  for (let i = period; i < dx.length; i += 1) adx = (adx * (period - 1) + dx[i]) / period;
  const regime = adx >= 25 ? "STRONG TREND" : adx >= 20 ? "TRENDING" : "RANGING";
  return { adx, plusDI, minusDI, regime };
}

function calcVWAP(candles, lookback = 60) {
  const slice = candles.slice(-lookback);
  let pv = 0;
  let v = 0;
  for (const c of slice) {
    const tp = (Number(c.high) + Number(c.low) + Number(c.close)) / 3;
    const vol = Number(c.volume || 0);
    pv += tp * vol;
    v += vol;
  }
  return v > 0 ? pv / v : null;
}

function calcSupertrend(candles, period = 10, mult = 3) {
  if (candles.length < period + 5) return { value: null, dir: "NEUTRAL" };
  const slice = candles.slice(-100);
  const atr = calcWilderATR(slice, period);
  if (!atr) return { value: null, dir: "NEUTRAL" };
  let upper = null;
  let lower = null;
  let dir = "BULLISH";
  let val = null;
  for (let i = period; i < slice.length; i += 1) {
    const hl2 = (Number(slice[i].high) + Number(slice[i].low)) / 2;
    const bU = hl2 + mult * atr;
    const bL = hl2 - mult * atr;
    const pc = Number(slice[i - 1].close);
    upper = upper === null || bU < upper || pc > upper ? bU : upper;
    lower = lower === null || bL > lower || pc < lower ? bL : lower;
    if (dir === "BULLISH" && Number(slice[i].close) < lower) dir = "BEARISH";
    else if (dir === "BEARISH" && Number(slice[i].close) > upper) dir = "BULLISH";
    val = dir === "BULLISH" ? lower : upper;
  }
  return { value: val, dir };
}

function IndicatorPanel({ candles }) {
  const closes = candles.map((c) => Number(c.close));
  const latest = candles.length ? candles[candles.length - 1] : null;
  const latestClose = latest ? Number(latest.close) : null;
  const latestVol = latest ? Number(latest.volume || 0) : 0;

  const ema20 = calcEMASeries(closes, 20).at(-1) ?? null;
  const ema50 = calcEMASeries(closes, 50).at(-1) ?? null;
  const ema200 = calcEMASeries(closes, 200).at(-1) ?? null;

  const rsiSeries = calcWilderRSISeries(closes, 14).filter((v) => v !== null);
  const rsi14 = rsiSeries.length ? rsiSeries[rsiSeries.length - 1] : null;
  let stochRsi = null;
  if (rsiSeries.length >= 14) {
    const recentRsi = rsiSeries.slice(-14);
    const minR = Math.min(...recentRsi);
    const maxR = Math.max(...recentRsi);
    stochRsi = maxR === minR ? 50 : ((rsi14 - minR) / (maxR - minR)) * 100;
  }

  const ema12 = calcEMASeries(closes, 12);
  const ema26 = calcEMASeries(closes, 26);
  const macdLine = [];
  for (let i = 0; i < closes.length; i += 1) {
    if (ema12[i] !== null && ema26[i] !== null) macdLine.push(ema12[i] - ema26[i]);
  }
  const macdSig = calcEMASeries(macdLine, 9).at(-1) ?? null;
  const macdHist = macdLine.length && macdSig !== null ? macdLine.at(-1) - macdSig : null;

  const atr14 = calcWilderATR(candles, 14);
  const atrPct = atr14 && latestClose ? (atr14 / latestClose) * 100 : null;
  const adxInfo = calcADX(candles, 14);
  const vwap = calcVWAP(candles, 60);
  const supertrend = calcSupertrend(candles, 10, 3);

  let bbSqueeze = false;
  if (closes.length >= 20) {
    const s = closes.slice(-20);
    const mean = s.reduce((a, b) => a + b, 0) / 20;
    const std = Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / 20);
    const widthPct = mean > 0 ? ((4 * std) / mean) * 100 : 1;
    bbSqueeze = widthPct < 0.65;
  }

  const avgVol =
    candles.length >= 20
      ? candles.slice(-20).reduce((sum, c) => sum + Number(c.volume), 0) / 20
      : null;
  const rvol = avgVol && avgVol > 0 ? latestVol / avgVol : null;

  const rows = [
    {
      label: "Market Regime (ADX 14)",
      value: adxInfo.adx !== null ? `${adxInfo.regime} · ADX ${adxInfo.adx.toFixed(1)}` : "Loading..."
    },
    {
      label: "Supertrend (10, 3)",
      value: supertrend.value ? `${supertrend.dir} · $${supertrend.value.toFixed(2)}` : "Loading...",
      tone: supertrend.dir === "BULLISH" ? "up-text" : supertrend.dir === "BEARISH" ? "down-text" : ""
    },
    {
      label: "Session VWAP (60)",
      value: vwap ? `$${vwap.toFixed(2)} (${latestClose >= vwap ? "Above" : "Below"})` : "Loading...",
      tone: vwap && latestClose ? (latestClose >= vwap ? "up-text" : "down-text") : ""
    },
    {
      label: "Wilder RSI (14) / StochRSI",
      value:
        rsi14 !== null
          ? `${rsi14.toFixed(1)} · Stoch ${stochRsi !== null ? stochRsi.toFixed(0) : "-"}`
          : "Loading..."
    },
    {
      label: "MACD Histogram (12,26,9)",
      value: macdHist !== null ? `${macdHist >= 0 ? "+" : ""}${macdHist.toFixed(4)}` : "Loading...",
      tone: macdHist !== null ? (macdHist >= 0 ? "up-text" : "down-text") : ""
    },
    {
      label: "Volatility (Wilder ATR 14)",
      value: atr14 ? `$${atr14.toFixed(2)} (${atrPct.toFixed(2)}%)` : "Loading..."
    },
    {
      label: "Bollinger Squeeze",
      value: bbSqueeze ? "Squeeze Active (Breakout Watch)" : "Normal Expansion"
    },
    {
      label: "Relative Volume (RVOL)",
      value: rvol !== null ? `${rvol.toFixed(2)}x avg` : "Loading..."
    },
    { label: "EMA 20 / 50 / 200", value: ema20 && ema50 ? `${ema20.toFixed(1)} / ${ema50.toFixed(1)} / ${ema200 ? ema200.toFixed(1) : "-"}` : "Loading..." }
  ];

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">Adaptive Quant Engine</p>
          <h2>Live Technical Indicators</h2>
        </div>
        <span
          className={`rating-badge ${
            adxInfo.regime === "STRONG TREND" || adxInfo.regime === "TRENDING" ? "buy" : "neutral"
          }`}
        >
          {adxInfo.regime}
        </span>
      </div>
      <div className="indicator-list">
        {rows.map((row) => (
          <div key={row.label}>
            <span>{row.label}</span>
            <strong className={row.tone || ""}>{row.value}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

export default IndicatorPanel;
