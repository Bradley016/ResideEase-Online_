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
  const [propertyId, setPropertyId] = useState("");
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [form, setForm] = useState({
    name: "",
    email: "",
    studentNumber: "",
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
  const residences = [...new Map(rooms.map(room => [
    String(room.property_id),
    { id: String(room.property_id), name: room.property_name },
  ])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const residenceRooms = rooms.filter(room => String(room.property_id) === propertyId);
  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signUp({ ...form, propertyId, roomId: form.roomId });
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
          Confirm your details against the residence allocation roster to create your account.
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
            Student number
            <input
              name="studentNumber"
              value={form.studentNumber}
              onChange={change}
              required
              autoComplete="off"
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
            Residence
            {loadingRooms ? (
              <LoadingState label="Loading residences" />
            ) : (
              <select
                value={propertyId}
                onChange={event => {
                  setPropertyId(event.target.value);
                  setForm(previous => ({ ...previous, roomId: "" }));
                }}
                required
              >
                <option value="">Select your residence</option>
                {residences.map(residence => (
                  <option key={residence.id} value={residence.id}>
                    {residence.name}
                  </option>
                ))}
              </select>
            )}
          </label>
          <label>
            Your room
            <select
              name="roomId"
              value={form.roomId}
              onChange={change}
              required
              disabled={loadingRooms || !propertyId}
            >
              <option value="">Select your allocated room</option>
              {residenceRooms.map(room => (
                <option key={room.id} value={room.id} disabled={!room.available}>
                  {room.room_number}{room.available ? "" : " · Already taken"}
                </option>
              ))}
            </select>
          </label>
          {!loadingRooms && !rooms.length && (
            <p className="muted" role="status">
              No rooms are available yet. Contact the residence administrator.
            </p>
          )}
          <button
            className="button button-dark button-full"
            disabled={busy || loadingRooms || !rooms.length || !propertyId || !form.roomId}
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
