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
  const [residences, setResidences] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [rosterAvailable, setRosterAvailable] = useState(false);
  const [propertyId, setPropertyId] = useState("");
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsFailed, setRoomsFailed] = useState(false);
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
      .registrationOptions()
      .then(options => {
        if (!Array.isArray(options?.residences) || !Array.isArray(options?.rooms)) {
          throw new Error("The server returned invalid residence registration options.");
        }
        setResidences(options.residences);
        setRooms(options.rooms);
        setRosterAvailable(Boolean(options.rosterAvailable));
      })
      .catch((e) => {
        setRoomsFailed(true);
        setError(e.message);
      })
      .finally(() => setLoadingRooms(false));
  }, []);
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });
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
          If your details match the uploaded residence roster, your room will be verified. If no roster is uploaded yet, you can still create an account; verification and ticket reporting will wait.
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
          {loadingRooms ? (
            <LoadingState label="Loading residences" />
          ) : roomsFailed ? (
            <p className="muted" role="status">
              Residence availability could not be loaded. Please try again before creating your account.
            </p>
          ) : residences.length ? (
            <>
              <label>
                Residence
                <select
                  value={propertyId}
                  onChange={event => {
                    setPropertyId(event.target.value);
                    setForm(previous => ({ ...previous, roomId: "" }));
                  }}
                  required={rosterAvailable}
                >
                  <option value="">
                    {rosterAvailable ? "Select your residence" : "Select your residence (optional)"}
                  </option>
                  {residences.map(residence => (
                    <option key={residence.id} value={residence.id}>
                      {residence.name}
                    </option>
                  ))}
                </select>
              </label>
              {rosterAvailable ? (
                <label>
                  Your room
                  <select
                    name="roomId"
                    value={form.roomId}
                    onChange={change}
                    required
                    disabled={!propertyId}
                  >
                    <option value="">Select your allocated room</option>
                    {residenceRooms.map(room => (
                      <option key={room.id} value={room.id} disabled={!room.available}>
                        {room.room_number}{room.available ? "" : " · Already taken"}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <div className="maintenance-residence-note" role="status">
                  The allocation roster is not uploaded yet. You can choose your residence now, but your room will be assigned after the roster is imported.
                </div>
              )}
            </>
          ) : (
            <div className="maintenance-residence-note" role="status">
              No residences are available in the database yet. You can create an account and sign in, then ask the administrator to add the residence and upload the allocation roster.
            </div>
          )}
          <button
            className="button button-dark button-full"
            disabled={busy || loadingRooms || roomsFailed || (rosterAvailable && (!propertyId || !form.roomId))}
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
