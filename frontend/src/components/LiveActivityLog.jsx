function LiveActivityLog({ logs }) {
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <p className="label">System Updates</p>
          <h2>Live Activity Feed</h2>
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
