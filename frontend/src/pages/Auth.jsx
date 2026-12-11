import { useState } from "react";
import { login, register } from "../api/authApi";

function Auth({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");
    setLoading(true);
    try {
      const result = mode === "login" ? await login(form) : await register(form);
      localStorage.setItem("authToken", result.token);
      onAuthenticated(result.user);
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not sign in. Please check your email and password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-shell">
      <form className="panel auth-panel" onSubmit={handleSubmit}>
        <div className="navbar-brand">
          <div className="brand-mark" aria-hidden="true">CM</div>
          <div>
            <p className="label">CandleMind</p>
            <h2>{mode === "login" ? "Welcome Back" : "Create Your Account"}</h2>
          </div>
        </div>
        <p className="helper-text" style={{ marginBottom: 4 }}>
          {mode === "login"
            ? "Sign in to view live crypto charts, practice paper trading, and chat with Gemini AI."
            : "Start practicing with virtual money, live market data, and TradingView tools."}
        </p>

        {mode === "register" && (
          <label className="auth-field">
            Full Name
            <input
              required
              placeholder="Enter your name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </label>
        )}

        <label className="auth-field">
          Email Address
          <input
            required
            placeholder="you@example.com"
            type="email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
          />
        </label>

        <label className="auth-field">
          Password
          <input
            required
            placeholder="Enter your password"
            type="password"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
          />
        </label>

        <button type="submit" className="btn-primary" disabled={loading}>
          {loading
            ? mode === "login"
              ? "Signing In..."
              : "Creating Account..."
            : mode === "login"
            ? "Sign In"
            : "Create Account"}
        </button>

        <button
          type="button"
          onClick={() => {
            setMessage("");
            setMode(mode === "login" ? "register" : "login");
          }}
        >
          {mode === "login" ? "New here? Create an account" : "Already have an account? Sign in"}
        </button>

        {message && <p className="error-text">{message}</p>}
      </form>
    </section>
  );
}

export default Auth;
