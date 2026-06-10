function LivePriceCard({ symbol, price, connected }) {
  return (
    <section className="metric-card price-card">
      <div>
        <p className="label">Live Price</p>
        <h2>{symbol}</h2>
      </div>
      <strong>{price ? `$${Number(price).toLocaleString(undefined, { maximumFractionDigits: 2 })}` : "Waiting..."}</strong>
      <span className={connected ? "status online" : "status offline"}>
        {connected ? "Live" : "Disconnected"}
      </span>
    </section>
  );
}

export default LivePriceCard;
