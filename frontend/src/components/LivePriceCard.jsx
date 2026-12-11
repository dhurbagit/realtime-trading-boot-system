import { useEffect, useState } from "react";
import { useRegion } from "../context/RegionContext.jsx";

function LivePriceCard({ symbol, price, connected }) {
  const { region, formatLocalMoney, formatRegionTime } = useRegion();
  const [clock, setClock] = useState(() => formatRegionTime(new Date()));

  useEffect(() => {
    setClock(formatRegionTime(new Date()));
    const timer = setInterval(() => {
      setClock(formatRegionTime(new Date()));
    }, 1000);
    return () => clearInterval(timer);
  }, [region.timezone]);

  const showConverted = region.currency !== "USD" && price;

  return (
    <section className="metric-card price-card">
      <div>
        <p className="label">
          {region.flag} {region.shortName} · {region.exchangeLabel}
        </p>
        <h2>{symbol}</h2>
        <span className="price-submeta">
          {region.timezone} · {clock}
        </span>
      </div>
      <div className="price-values">
        <strong>
          {price ? `$${Number(price).toLocaleString(undefined, { maximumFractionDigits: 2 })}` : "Waiting..."}
        </strong>
        {showConverted && (
          <span className="local-price-value">
            ≈ {formatLocalMoney(price)} ({region.currency})
          </span>
        )}
      </div>
      <span className={connected ? "status online" : "status offline"}>
        {connected ? "Live" : "Disconnected"}
      </span>
    </section>
  );
}

export default LivePriceCard;
