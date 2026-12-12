import AuthVisual from "../components/AuthVisual";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import ErrorMessage from "../components/ErrorMessage";

export default function SignIn() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ identifier: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const signedInUser = await signIn(form);
      const destination = signedInUser.role === "admin" ? "/admin" : "/dashboard";
      navigate(location.state?.from || destination, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-layout">
      <AuthVisual />
      <section className="auth-card">
        <span className="eyebrow">YOUR MAINTENANCE WORKSPACE</span>
        <h2>Sign in</h2>
        <p className="muted">Students use their student number. Staff and administrators use their generated login number.</p>
        <ErrorMessage message={error} />
        <form className="form-stack" onSubmit={submit}>
          <label>
            Student number / staff or admin number
            <input
              type="text"
              name="identifier"
              autoComplete="username"
              placeholder="e.g. 12345678, ADM-000007, or STAFF-000008"
              value={form.identifier}
              onChange={change}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              value={form.password}
              onChange={change}
              required
            />
          </label>
          <div className="auth-options">
            <Link to="/forgot-password">Forgot password?</Link>
          </div>
          <button className="button button-dark button-full" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"} <span>↗</span>
          </button>
        </form>
        <p className="auth-switch">
          Students new to ResideEase? <Link to="/sign-up">Create an account</Link>
        </p>
      </section>
    </main>
  );
}
