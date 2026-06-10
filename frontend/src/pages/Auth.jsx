import { useState } from "react";
import { login, register } from "../api/authApi";

function Auth({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [message, setMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");
    try {
      const result = mode === "login" ? await login(form) : await register(form);
      localStorage.setItem("authToken", result.token);
      onAuthenticated(result.user);
    } catch (error) {
      setMessage(error.response?.data?.message || error.message);
    }
  }

  return (
    <section className="auth-shell">
      <form className="panel auth-panel" onSubmit={handleSubmit}>
        <p className="label">Paper Trading Platform</p>
        <h2>{mode === "login" ? "Login" : "Register"}</h2>
        {mode === "register" && (
          <input placeholder="Name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
        )}
        <input placeholder="Email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        <input placeholder="Password" type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
        <button type="submit">{mode === "login" ? "Login" : "Create Account"}</button>
        <button type="button" onClick={() => setMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? "Need an account?" : "Already have an account?"}
        </button>
        {message && <p className="error-text">{message}</p>}
      </form>
    </section>
  );
}

export default Auth;
