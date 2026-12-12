import AuthVisual from "../components/AuthVisual";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import ErrorMessage from "../components/ErrorMessage";
import LoadingState from "../components/LoadingState";

export default function SignUp() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [rooms, setRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    roomId: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api
      .rooms()
      .then(setRooms)
      .catch((e) => setError(e.message))
      .finally(() => setLoadingRooms(false));
  }, []);
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signUp({ ...form, roomId: form.roomId });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-layout">
      <AuthVisual students />
      <section className="auth-card">
        <span className="eyebrow">GET STARTED</span>
        <h2>Create account</h2>
        <p className="muted">
          Connect your account to your residence room to start reporting maintenance issues.
        </p>
        <ErrorMessage message={error} />
        <form className="form-stack" onSubmit={submit}>
          <label>
            Full name
            <input
              name="name"
              autoComplete="name"
              value={form.name}
              onChange={change}
              required
            />
          </label>
          <label>
            Email address
            <input
              type="email"
              name="email"
              autoComplete="email"
              value={form.email}
              onChange={change}
              required
            />
          </label>
          <label>
            Password <small className="field-hint">At least 8 characters</small>
            <input
              type="password"
              name="password"
              minLength="8"
              autoComplete="new-password"
              value={form.password}
              onChange={change}
              required
            />
          </label>
          <label>
            Your room
            {loadingRooms ? (
              <LoadingState label="Loading rooms" />
            ) : (
              <select
                name="roomId"
                value={form.roomId}
                onChange={change}
                required
              >
                <option value="">Select your residence room</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.property_name}, {room.room_number}
                  </option>
                ))}
              </select>
            )}
          </label>
          <button
            className="button button-dark button-full"
            disabled={busy || loadingRooms || !rooms.length}
          >
            {busy ? "Creating account…" : "Create account"} <span>↗</span>
          </button>
        </form>
        <p className="auth-switch">
          Already registered? <Link to="/sign-in">Sign in</Link>
        </p>
      </section>
    </main>
  );
}
