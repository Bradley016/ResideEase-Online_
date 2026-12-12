import CampusBanner from "../components/CampusBanner";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import ErrorMessage from "../components/ErrorMessage";
import LoadingState from "../components/LoadingState";

const initialStaff = { name: "", email: "", password: "", role: "maintenance", propertyId: "" };

export default function AdminPanel() {
  const { user, refreshUser } = useAuth();
  const [property, setProperty] = useState("");
  const [roomCount, setRoomCount] = useState("");
  const [staff, setStaff] = useState(initialStaff);
  const [profile, setProfile] = useState({ name: "", email: "", currentPassword: "", newPassword: "" });
  const [rosterFile, setRosterFile] = useState(null);
  const rosterInput = useRef(null);
  const [residenceList, setResidenceList] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [students, setStudents] = useState([]);
  const [assignments, setAssignments] = useState({});
  const [rooms, setRooms] = useState([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState("");
  const [errors, setErrors] = useState({ property: "", staff: "", accounts: "", roster: "", profile: "" });
  const [messages, setMessages] = useState({
    property: "",
    staff: "",
    accounts: "",
    roster: "",
    profile: "",
  });
  const [busy, setBusy] = useState("");

  const loadRooms = useCallback(async () => {
    setRoomsLoading(true);
    setRoomsError("");
    try {
      const [result, residences, members, studentAccounts] = await Promise.all([
        api.rooms(),
        api.properties(),
        api.staff(),
        api.students(),
      ]);
      if (!Array.isArray(residences) || !Array.isArray(members) || !Array.isArray(studentAccounts)) throw new Error("Could not load residence and account records.");
      setResidenceList(residences);
      setStaffList(members);
      setStudents(studentAccounts);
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

  useEffect(() => {
    if (user) setProfile(previous => ({ ...previous, name: user.name, email: user.email }));
  }, [user]);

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
    return [...known.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [rooms, residenceList]);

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
    if (!/^\d+$/.test(roomCount) || Number(roomCount) < 1 || Number(roomCount) > 10000) {
      fail("property", "Enter a room count between 1 and 10000.");
      return;
    }
    setBusy("property");
    try {
      await api.addProperty(name, Number(roomCount));
      setProperty("");
      setRoomCount("");
      succeed("property", `${name} was created with capacity for ${Number(roomCount)} rooms. Upload the roster to add allocated room numbers.`);
      await loadRooms();
    } catch (err) {
      fail("property", err.message);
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
      const created = await api.addStaff(details);
      setStaff(initialStaff);
      succeed("staff", `${details.role === "admin" ? "Administrator" : "Staff"} account created. Login number: ${created.login_number}`);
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

  async function deleteAccount(account) {
    if (busy) return;
    const isStudent = account.role === "student";
    const impact = isStudent
      ? "Their submitted tickets and comments will also be deleted."
      : "Their submitted tickets and comments will be deleted, and their assigned tickets will be unassigned.";
    if (!window.confirm(`Delete ${account.name}'s account? ${impact} This cannot be undone.`)) return;

    clearFeedback("accounts");
    setBusy("delete-" + account.id);
    try {
      await api.deleteUser(account.id);
      succeed("accounts", `${account.name}'s account was deleted.`);
      await loadRooms();
    } catch (error) {
      fail("accounts", error.message);
    } finally {
      setBusy("");
    }
  }

  async function submitRoster(event) {
    event.preventDefault();
    if (busy) return;
    clearFeedback("roster");
    if (!rosterFile) {
      fail("roster", "Choose a CSV or Excel .xlsx roster first.");
      return;
    }
    if (!/\.(csv|xlsx)$/i.test(rosterFile.name) || rosterFile.size > 5 * 1024 * 1024) {
      fail("roster", "Choose a CSV or Excel .xlsx file smaller than 5 MB.");
      return;
    }
    setBusy("roster");
    try {
      const result = await api.uploadStudentRoster(rosterFile);
      setRosterFile(null);
      if (rosterInput.current) rosterInput.current.value = "";
      succeed("roster", `Imported ${result.imported} student records and registered ${result.roomsCreated} room numbers. Existing roster entries for the residences in this file were replaced.`);
      await loadRooms();
    } catch (error) {
      fail("roster", error.message);
    } finally {
      setBusy("");
    }
  }

  async function submitProfile(event) {
    event.preventDefault();
    if (busy) return;
    clearFeedback("profile");
    if (!profile.name.trim() || !profile.email.trim() || !profile.currentPassword) {
      fail("profile", "Enter your name, email, and current password.");
      return;
    }
    if (profile.newPassword && profile.newPassword.length < 8) {
      fail("profile", "The new password must be at least 8 characters.");
      return;
    }
    setBusy("profile");
    try {
      await api.updateAdminProfile({
        name: profile.name,
        email: profile.email,
        currentPassword: profile.currentPassword,
        ...(profile.newPassword ? { newPassword: profile.newPassword } : {}),
      });
      setProfile(previous => ({ ...previous, currentPassword: "", newPassword: "" }));
      await refreshUser();
      succeed("profile", "Your administrator profile was updated.");
    } catch (error) {
      fail("profile", error.message);
    } finally {
      setBusy("");
    }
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
      <section className="panel residence-staff-panel">
        <span className="eyebrow">ADMIN PROFILE</span>
        <h2>Update your profile</h2>
        {user.login_number && <p className="muted">Administrator number: <strong>{user.login_number}</strong></p>}
        <p className="muted">Confirm your current password to save profile changes. Leave the new password blank to keep your current password.</p>
        <ErrorMessage message={errors.profile} />
        {messages.profile && <div className="alert alert-success" role="status">{messages.profile}</div>}
        <form className="form-grid admin-profile-form" onSubmit={submitProfile}>
          <label>
            Name
            <input autoComplete="name" value={profile.name} onChange={event => setProfile(previous => ({ ...previous, name: event.target.value }))} required disabled={!!busy} />
          </label>
          <label>
            Email
            <input type="email" autoComplete="email" value={profile.email} onChange={event => setProfile(previous => ({ ...previous, email: event.target.value }))} required disabled={!!busy} />
          </label>
          <label>
            Current password
            <input type="password" autoComplete="current-password" value={profile.currentPassword} onChange={event => setProfile(previous => ({ ...previous, currentPassword: event.target.value }))} required disabled={!!busy} />
          </label>
          <label>
            New password <small className="field-hint">Optional; at least 8 characters</small>
            <input type="password" autoComplete="new-password" minLength="8" value={profile.newPassword} onChange={event => setProfile(previous => ({ ...previous, newPassword: event.target.value }))} disabled={!!busy} />
          </label>
          <div className="span-2">
            <button className="button button-dark" disabled={!!busy || !profile.name.trim() || !profile.email.trim() || !profile.currentPassword}>
              {busy === "profile" ? "Saving…" : "Save profile ↗"}
            </button>
          </div>
        </form>
      </section>
      <div className="admin-grid">
        <section className="panel">
          <span className="eyebrow">01 · RESIDENCES</span>
          <h2>Add a property</h2>
          <p className="muted">
            Set the room capacity for this residence. Room numbers come from the verified student roster.
          </p>
          <ErrorMessage message={errors.property} />
          {messages.property && (
            <div className="alert alert-success" role="status">
              {messages.property}
            </div>
          )}
          <form className="form-stack" onSubmit={submitProperty}>
            <label>
              Residence name
              <input
                value={property}
                onChange={(event) => setProperty(event.target.value)}
                required
                placeholder="e.g. Your residence name"
                disabled={!!busy}
              />
            </label>
            <label>
              Number of rooms
              <input
                type="number"
                min="1"
                max="10000"
                step="1"
                value={roomCount}
                onChange={event => setRoomCount(event.target.value)}
                required
                disabled={!!busy}
              />
            </label>
            <button
              className="button button-dark"
              disabled={!!busy || !property.trim() || !roomCount}
            >
              {busy === "property" ? "Creating…" : "Add property ↗"}
            </button>
          </form>
        </section>
        <section className="panel">
          <span className="eyebrow">02 · STUDENT ROSTER</span>
          <h2>Upload allocated rooms</h2>
          <p className="muted">
            Upload a CSV or Excel .xlsx file with the columns Name, Student Number, Email, Residence, and Room Number. Keep student numbers formatted as text to preserve leading zeroes. A room can be allocated to one student. For each residence in the file, the upload replaces its existing roster entries.
          </p>
          <ErrorMessage message={errors.roster} />
          {messages.roster && <div className="alert alert-success" role="status">{messages.roster}</div>}
          {roomsError && <ErrorMessage message={roomsError} onRetry={loadRooms} />}
          <form className="form-stack" onSubmit={submitRoster}>
            <label>
              Student allocation spreadsheet
              <input
                ref={rosterInput}
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={event => setRosterFile(event.target.files?.[0] || null)}
                required
                disabled={!!busy}
              />
            </label>
            <button className="button button-dark" disabled={!!busy || !rosterFile}>
              {busy === "roster" ? "Importing…" : "Upload roster ↗"}
            </button>
          </form>
        </section>
        <section className="panel admin-staff-card">
          <span className="eyebrow">03 · MAINTENANCE TEAM</span>
          <h2>Create a staff account</h2>
          <p className="muted">
            Login numbers are generated automatically. Assign each maintenance person to the residence they look after. Administrators can manage all residences.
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
      <section className="panel residence-staff-panel">
        <span className="eyebrow">EXISTING MAINTENANCE ACCOUNTS</span>
        <h2>Who looks after each residence?</h2>
        <p className="muted">Link existing maintenance staff to a residence. Reassign or complete their active tickets before moving them.</p>
        <ErrorMessage message={errors.assignment} />
        {messages.assignment && <div className="alert alert-success" role="status">{messages.assignment}</div>}
        <ErrorMessage message={errors.accounts} />
        {messages.accounts && <div className="alert alert-success" role="status">{messages.accounts}</div>}
        {roomsLoading ? <LoadingState label="Loading maintenance staff" /> : staffList.filter(member => member.role === "maintenance").length ? (
          <div className="residence-staff-list">
            {staffList.filter(member => member.role === "maintenance").map(member => (
              <div className="residence-staff-row" key={member.id}>
                <div>
                  <strong>{member.name}</strong>
                  {member.login_number && <span>Staff number: {member.login_number}</span>}
                  <small>{member.email}</small>
                  <span>{member.maintenance_property_name || "No residence assigned"}</span>
                </div>
                <label>
                  <span className="sr-only">Residence for {member.name}</span>
                  <select value={assignments[member.id] ?? String(member.maintenance_property_id ?? "")} onChange={event => setAssignments(previous => ({...previous, [member.id]: event.target.value}))} disabled={!!busy}>
                    <option value="">No residence assigned</option>
                    {properties.map(item => <option key={item.id} value={item.id} disabled={Boolean(item.maintenance_staff_id && item.maintenance_staff_id !== member.id)}>{item.name}{item.maintenance_staff_id && item.maintenance_staff_id !== member.id ? " · Assigned" : ""}</option>)}
                  </select>
                </label>
                <button className="button button-dark button-small" type="button" onClick={() => saveResidence(member)} disabled={!!busy || !Object.prototype.hasOwnProperty.call(assignments, member.id) || assignments[member.id] === String(member.maintenance_property_id ?? "")}>
                  {busy === "assignment-" + member.id ? "Saving…" : "Save residence"}
                </button>
                <button className="button button-outline button-small account-delete-button" type="button" onClick={() => deleteAccount(member)} disabled={!!busy}>
                  {busy === "delete-" + member.id ? "Deleting…" : "Delete staff"}
                </button>
              </div>
            ))}
          </div>
        ) : <p className="muted">No maintenance accounts yet. Create the first one above.</p>}
      </section>
      <section className="panel residence-staff-panel">
        <span className="eyebrow">STUDENT ACCOUNTS</span>
        <h2>Manage student access</h2>
        <p className="muted">Deleting a student also deletes their submitted maintenance tickets and comments.</p>
        {roomsLoading ? <LoadingState label="Loading student accounts" /> : students.length ? (
          <div className="account-user-list">
            {students.map(student => (
              <div className="account-user-row" key={student.id}>
                <div>
                  <strong>{student.name}</strong>
                  <small>{student.email}</small>
                  {student.student_number && <span>Student number: {student.student_number}</span>}
                  {student.residence_name && <span>Residence: {student.residence_name}</span>}
                  <span>{student.roster_verified ? "Residence verified" : "Pending residence verification"}</span>
                </div>
                <button className="button button-outline button-small account-delete-button" type="button" onClick={() => deleteAccount(student)} disabled={!!busy}>
                  {busy === "delete-" + student.id ? "Deleting…" : "Delete student"}
                </button>
              </div>
            ))}
          </div>
        ) : <p className="muted">No student accounts found.</p>}
      </section>
    </main>
  );
}


