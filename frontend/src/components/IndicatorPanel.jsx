function calculateEMA(values, period) {
  if (values.length < period) return null;
  const multiplier = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;

  for (let index = period; index < values.length; index += 1) {
    ema = (values[index] - ema) * multiplier + ema;
  }

  return ema;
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
  return 100 - 100 / (1 + relativeStrength);
}

function IndicatorPanel({ candles }) {
  const closes = candles.map((candle) => Number(candle.close));
  const indicators = {
    ema20: calculateEMA(closes, 20),
    ema50: calculateEMA(closes, 50),
    ema200: calculateEMA(closes, 200),
    rsi14: calculateRSI(closes, 14),
    volumeAverage: candles.length >= 20 ? candles.slice(-20).reduce((sum, candle) => sum + Number(candle.volume), 0) / 20 : null
  };

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">Indicators</p>
          <h2>EMA / RSI</h2>
        </div>
      </div>
      <div className="indicator-list">
        {Object.entries(indicators).map(([key, value]) => (
          <div key={key}>
            <span>{key.toUpperCase()}</span>
            <strong>{value ? value.toFixed(key === "rsi14" ? 2 : 4) : "Need history"}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

export default IndicatorPanel;
