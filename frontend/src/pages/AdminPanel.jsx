import CampusBanner from "../components/CampusBanner";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import ErrorMessage from "../components/ErrorMessage";
import LoadingState from "../components/LoadingState";

const initialStaff = { name: "", email: "", password: "", role: "maintenance", propertyId: "" };

function createdPropertyId(result) {
  const candidate =
    result?.id ??
    result?.propertyId ??
    result?.property_id ??
    result?.property?.id;
  return (typeof candidate === "string" || typeof candidate === "number") &&
    String(candidate).trim()
    ? String(candidate)
    : null;
}

export default function AdminPanel() {
  const [property, setProperty] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [staff, setStaff] = useState(initialStaff);
  const [residenceList, setResidenceList] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [assignments, setAssignments] = useState({});
  const [rooms, setRooms] = useState([]);
  const [createdProperties, setCreatedProperties] = useState([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState("");
  const [errors, setErrors] = useState({ property: "", room: "", staff: "" });
  const [messages, setMessages] = useState({
    property: "",
    room: "",
    staff: "",
  });
  const [busy, setBusy] = useState("");

  const loadRooms = useCallback(async () => {
    setRoomsLoading(true);
    setRoomsError("");
    try {
      const [result, residences, members] = await Promise.all([api.rooms(), api.properties(), api.staff()]);
      if (!Array.isArray(residences) || !Array.isArray(members)) throw new Error("Could not load residence and staff records.");
      setResidenceList(residences);
      setStaffList(members);
      if (!Array.isArray(result))
        throw new Error("The server returned an invalid room list.");
      setRooms(result);
    } catch (err) {
      setRoomsError(err.message);
    } finally {
      setRoomsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const properties = useMemo(() => {
    const known = new Map(residenceList.map(item => [String(item.id), {...item, id:String(item.id)}]));
    for (const room of rooms) {
      if (room.property_id != null && room.property_name) {
        known.set(String(room.property_id), { ...known.get(String(room.property_id)),
          id: String(room.property_id),
          name: room.property_name,
        });
      }
    }
    for (const item of createdProperties) known.set(item.id, { ...known.get(item.id), ...item });
    return [...known.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [rooms, createdProperties, residenceList]);

  const clearFeedback = (kind) => {
    setErrors((previous) => ({ ...previous, [kind]: "" }));
    setMessages((previous) => ({ ...previous, [kind]: "" }));
  };
  const fail = (kind, message) =>
    setErrors((previous) => ({ ...previous, [kind]: message }));
  const succeed = (kind, message) =>
    setMessages((previous) => ({ ...previous, [kind]: message }));

  async function submitProperty(event) {
    event.preventDefault();
    if (busy) return;
    clearFeedback("property");
    const name = property.trim();
    if (!name) {
      fail("property", "Please enter a property name.");
      return;
    }
    setBusy("property");
    try {
      const result = await api.addProperty(name);
      const id = createdPropertyId(result);
      setProperty("");
      // Never select an existing property in place of one whose ID is unknown.
      setPropertyId(id || "");
      if (id) {
        setCreatedProperties((previous) => [
          ...previous.filter((item) => item.id !== id),
          { id, name },
        ]);
        succeed(
          "property",
          `${name} was created and is ready for room registration.`,
        );
      } else {
        succeed(
          "property",
          `${name} was created, but its details could not be confirmed. Refresh the page before adding rooms. If it is still missing, contact your system administrator.`,
        );
      }
      await loadRooms();
    } catch (err) {
      fail("property", err.message);
    } finally {
      setBusy("");
    }
  }

  async function submitRoom(event) {
    event.preventDefault();
    if (busy) return;
    clearFeedback("room");
    const number = roomNumber.trim();
    if (!properties.some((item) => item.id === propertyId)) {
      fail("room", "Please select a valid property.");
      return;
    }
    if (!number) {
      fail("room", "Please enter a room number.");
      return;
    }
    setBusy("room");
    try {
      await api.addRoom(propertyId, number);
      setRoomNumber("");
      succeed("room", `Room ${number} was created successfully.`);
      await loadRooms();
    } catch (err) {
      fail("room", err.message);
    } finally {
      setBusy("");
    }
  }

  async function submitStaff(event) {
    event.preventDefault();
    if (busy) return;
    clearFeedback("staff");
    const details = {
      ...staff,
      name: staff.name.trim(),
      email: staff.email.trim(),
    };
    if (!details.name || !details.email || details.password.length < 8) {
      fail(
        "staff",
        "Enter a name, email, and a password of at least 8 characters.",
      );
      return;
    }
    if (!["maintenance", "admin"].includes(details.role)) {
      fail("staff", "Choose a valid staff role.");
      return;
    }
    if (details.role === "maintenance" && !properties.some(item => item.id === String(details.propertyId))) { fail("staff", "Select the residence this maintenance person will look after."); return; }
    setBusy("staff");
    try {
      await api.addStaff(details);
      setStaff(initialStaff);
      succeed("staff", "Staff account created successfully.");
      await loadRooms();
    } catch (err) {
      fail("staff", err.message);
    } finally {
      setBusy("");
    }
  }

  async function saveResidence(member) {
    const selected=assignments[member.id] ?? String(member.maintenance_property_id ?? "");

    clearFeedback("assignment"); setBusy("assignment-"+member.id);
    try { await api.assignStaffResidence(member.id, selected || null); setAssignments(previous=>{const updated={...previous};delete updated[member.id];return updated;}); succeed("assignment", member.name + "’s residence was updated."); await loadRooms(); }
    catch(error){fail("assignment",error.message);} finally{setBusy("");}
  }

  return (
    <main className="page-wrap admin-page">
      <section className="dashboard-heading">
        <div>
          <span className="eyebrow">ADMINISTRATION</span>
          <h1>
            Manage your <span>residence.</span>
          </h1>
          <p>Keep residence records and maintenance team access organised.</p>
        </div>
      </section>
      <CampusBanner staff />
      <div className="admin-grid">
        <section className="panel">
          <span className="eyebrow">01 · RESIDENCES</span>
          <h2>Add a property</h2>
          <p className="muted">
            Create a residence property to organise rooms.
          </p>
          <ErrorMessage message={errors.property} />
          {messages.property && (
            <div className="alert alert-success" role="status">
              {messages.property}
            </div>
          )}
          <form className="form-stack" onSubmit={submitProperty}>
            <label>
              Property name
              <input
                value={property}
                onChange={(event) => setProperty(event.target.value)}
                required
                placeholder="e.g. Your residence name"
                disabled={!!busy}
              />
            </label>
            <button
              className="button button-dark"
              disabled={!!busy || !property.trim()}
            >
              {busy === "property" ? "Creating…" : "Add property ↗"}
            </button>
          </form>
        </section>
        <section className="panel">
          <span className="eyebrow">02 · ROOMS</span>
          <h2>Add a room</h2>
          <p className="muted">
            Rooms are available in the student sign-up list.
          </p>
          {roomsLoading && (
            <LoadingState label="Loading properties from rooms" />
          )}
          <ErrorMessage message={roomsError} onRetry={loadRooms} />
          <ErrorMessage message={errors.room} />
          {messages.room && (
            <div className="alert alert-success" role="status">
              {messages.room}
            </div>
          )}
          {!roomsLoading && !properties.length && (
            <p className="muted" role="status">
              No residences are available yet. Add a property first, then register its rooms here.
            </p>
          )}
          <form className="form-stack" onSubmit={submitRoom}>
            <label>
              Property
              <select
                value={propertyId}
                onChange={(event) => setPropertyId(event.target.value)}
                disabled={!!busy || roomsLoading || !properties.length}
                required
              >
                <option value="">Select property</option>
                {properties.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <small className="field-hint">
                Choose the residence this room belongs to.
              </small>
            </label>
            <label>
              Room number
              <input
                value={roomNumber}
                onChange={(event) => setRoomNumber(event.target.value)}
                required
                placeholder="e.g. B204"
                disabled={!!busy}
              />
            </label>
            <button
              className="button button-dark"
              disabled={
                !!busy || roomsLoading || !propertyId || !roomNumber.trim()
              }
            >
              {busy === "room" ? "Creating…" : "Add room ↗"}
            </button>
          </form>
        </section>
        <section className="panel admin-staff-card">
          <span className="eyebrow">03 · MAINTENANCE TEAM</span>
          <h2>Create a staff account</h2>
          <p className="muted">
            Assign each maintenance person to the residence they look after. Administrators can manage all residences.
          </p>
          <ErrorMessage message={errors.staff} />
          {messages.staff && (
            <div className="alert alert-success" role="status">
              {messages.staff}
            </div>
          )}
          <form className="form-grid" onSubmit={submitStaff}>
            <label>
              Name
              <input
                value={staff.name}
                onChange={(event) =>
                  setStaff((previous) => ({
                    ...previous,
                    name: event.target.value,
                  }))
                }
                autoComplete="name"
                required
                disabled={!!busy}
              />
            </label>
            <label>
              Email
              <input
                type="email"
                value={staff.email}
                onChange={(event) =>
                  setStaff((previous) => ({
                    ...previous,
                    email: event.target.value,
                  }))
                }
                autoComplete="email"
                required
                disabled={!!busy}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                minLength="8"
                value={staff.password}
                onChange={(event) =>
                  setStaff((previous) => ({
                    ...previous,
                    password: event.target.value,
                  }))
                }
                autoComplete="new-password"
                required
                disabled={!!busy}
              />
            </label>
            <label>
              Role
              <select
                value={staff.role}
                onChange={(event) =>
                  setStaff((previous) => ({
                    ...previous,
                    role: event.target.value,
                  }))
                }
                disabled={!!busy}
              >
                <option value="maintenance">Maintenance</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            {staff.role === "maintenance" && <label className="span-2">Residence to maintain<select required value={staff.propertyId} onChange={event=>setStaff(previous=>({...previous,propertyId:event.target.value}))} disabled={!!busy || roomsLoading}><option value="">Select a residence</option>{properties.map(item=><option key={item.id} value={item.id} disabled={Boolean(item.maintenance_staff_id)}>{item.name}{item.maintenance_staff_id ? " · Already has a maintenance person" : ""}</option>)}</select><small className="field-hint">One maintenance person per residence. They will receive an in-app notification when you assign them a ticket.</small></label>}
            <div className="span-2">
              <button
                className="button button-dark"
                disabled={
                  (staff.role === "maintenance" && (!staff.propertyId || roomsLoading)) ||
                  !!busy ||
                  !staff.name.trim() ||
                  !staff.email.trim() ||
                  staff.password.length < 8
                }
              >
                {busy === "staff" ? "Creating…" : "Create staff account ↗"}
              </button>
            </div>
          </form>
        </section>
      </div>
      <section className="panel residence-staff-panel"><span className="eyebrow">EXISTING MAINTENANCE ACCOUNTS</span><h2>Who looks after each residence?</h2><p className="muted">Link existing maintenance staff to a residence. Reassign or complete their active tickets before moving them.</p><ErrorMessage message={errors.assignment} />{messages.assignment && <div className="alert alert-success" role="status">{messages.assignment}</div>}
      {roomsLoading ? <LoadingState label="Loading maintenance staff" /> : staffList.filter(member=>member.role === "maintenance").length ? <div className="residence-staff-list">{staffList.filter(member=>member.role === "maintenance").map(member=><div className="residence-staff-row" key={member.id}><div><strong>{member.name}</strong><small>{member.email}</small><span>{member.maintenance_property_name || "No residence assigned"}</span></div><label><span className="sr-only">Residence for {member.name}</span><select value={assignments[member.id] ?? String(member.maintenance_property_id ?? "")} onChange={event=>setAssignments(previous=>({...previous,[member.id]:event.target.value}))} disabled={!!busy}><option value="">No residence assigned</option>{properties.map(item=><option key={item.id} value={item.id} disabled={Boolean(item.maintenance_staff_id && item.maintenance_staff_id !== member.id)}>{item.name}{item.maintenance_staff_id && item.maintenance_staff_id !== member.id ? " · Assigned" : ""}</option>)}</select></label><button className="button button-dark button-small" type="button" onClick={()=>saveResidence(member)} disabled={!!busy || !Object.prototype.hasOwnProperty.call(assignments, member.id) || assignments[member.id] === String(member.maintenance_property_id ?? "")}>{busy === "assignment-"+member.id ? "Saving…" : "Save residence"}</button></div>)}</div> : <p className="muted">No maintenance accounts yet. Create the first one above.</p>}</section>
    </main>
  );
}


