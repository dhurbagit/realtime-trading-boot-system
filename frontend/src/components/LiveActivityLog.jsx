function LiveActivityLog({ logs }) {
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">Live Activity</p>
          <h2>Event Log</h2>
        </div>
      </div>
      <div className="log-list">
        {logs.map((log, index) => (
          <p key={`${log}-${index}`}>{log}</p>
        ))}
      </div>
    </section>
  );
}

export default LiveActivityLog;
