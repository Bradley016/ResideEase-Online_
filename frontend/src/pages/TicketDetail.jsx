import Icon from "../components/Icon";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import StatusBadge from "../components/StatusBadge";
import LoadingState from "../components/LoadingState";
import ErrorMessage from "../components/ErrorMessage";
import { dateTime, initials, titleCase } from "../utils/formatters";

const statuses = ["open", "assigned", "in_progress", "resolved", "closed"];
const priorities = ["low", "medium", "high", "urgent"];

function commentAuthor(comment) {
  if (typeof comment.author === "string") return comment.author;
  return (
    comment.author_name ||
    comment.created_by_name ||
    comment.author?.name ||
    "Resident"
  );
}

function commentRole(comment) {
  return (
    comment.author_role || comment.role || comment.author?.role || "student"
  );
}

function ticketChoices(ticket) {
  return {
    status: ticket.status || "open",
    priority: ticket.priority || "medium",
    assignedTo: String(ticket.assigned_to ?? ""),
  };
}

export default function TicketDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const staff = ["maintenance", "admin"].includes(user.role);
  const admin = user.role === "admin";
  const [ticket, setTicket] = useState(null);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [staffLoading, setStaffLoading] = useState(admin);
  const [staffError, setStaffError] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState("");
  const [changes, setChanges] = useState({
    status: "",
    priority: "",
    assignedTo: "",
  });
  const requestSequence = useRef(0);

  const refreshTicket = useCallback(async () => {
    const requestId = ++requestSequence.current;
    const result = await api.ticket(id);
    if (!result || typeof result !== "object")
      throw new Error("The server returned an invalid ticket.");
    if (requestId === requestSequence.current) {
      setTicket(result);
      setChanges(ticketChoices(result));
    }
    return result;
  }, [id]);

  useEffect(() => {
    setTicket(null);
    setLoading(true);
    setError("");
    setSuccess("");
    refreshTicket()
      .catch((err) => {
        setError(err.message);
      })
      .finally(() => setLoading(false));
    return () => {
      requestSequence.current += 1;
    };
  }, [refreshTicket]);

  useEffect(() => {
    if (!admin || !ticket?.property_id) { setStaffLoading(false); return; }
    let active = true;
    setStaffLoading(true);
    setStaffError("");
    api
      .staff(ticket.property_id)
      .then((result) => {
        if (!Array.isArray(result))
          throw new Error("The server returned an invalid staff list.");
        if (active) setStaffList(result);
      })
      .catch((err) => {
        if (active) setStaffError(err.message);
      })
      .finally(() => {
        if (active) setStaffLoading(false);
      });
    return () => {
      active = false;
    };
  }, [admin, ticket?.property_id]);

  const currentAssignee = String(ticket?.assigned_to ?? "");
  const changedFields = {};
  if (ticket && staff) {
    if (changes.status !== ticket.status) changedFields.status = changes.status;
    if (changes.priority !== ticket.priority)
      changedFields.priority = changes.priority;
    if (admin && changes.assignedTo !== currentAssignee) {
      changedFields.assignedTo = changes.assignedTo || null;
    }
  }
  const hasChanges = Object.keys(changedFields).length > 0;

  async function saveChanges(event) {
    event.preventDefault();
    if (!staff || !hasChanges || busy) return;
    setBusy("save");
    setError("");
    setSuccess("");
    try {
      await api.updateTicket(id, changedFields);
      try {
        await refreshTicket();
        setSuccess("Ticket changes saved successfully.");
      } catch (err) {
        setError(
          `Changes were saved, but the latest ticket could not be loaded: ${err.message}`,
        );
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  async function postComment(event) {
    event.preventDefault();
    if (!comment.trim() || busy) return;
    setBusy("comment");
    setError("");
    setSuccess("");
    try {
      await api.addComment(id, comment.trim());
      setComment("");
      try {
        await refreshTicket();
        setSuccess("Comment posted successfully.");
      } catch (err) {
        setError(
          `Comment posted, but the latest updates could not be loaded: ${err.message}`,
        );
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  if (loading)
    return (
      <main className="page-wrap">
        <LoadingState label="Loading ticket" />
      </main>
    );
  if (!ticket)
    return (
      <main className="page-wrap detail-page">
        <ErrorMessage
          message={error || "Ticket could not be found."}
          onRetry={() => {
            setLoading(true);
            refreshTicket()
              .catch((err) => setError(err.message))
              .finally(() => setLoading(false));
          }}
        />
        <Link to="/dashboard" className="text-link">
          ← Back to tickets
        </Link>
      </main>
    );

  const comments = Array.isArray(ticket.comments) ? ticket.comments : [];
  const assignedStaffKnown = staffList.some(
    (member) => String(member.id) === currentAssignee,
  );

  return (
    <main className="page-wrap detail-page">
      <Link to="/dashboard" className="back-link">
        ← Back to tickets
      </Link>
      <ErrorMessage
        message={error}
        onRetry={() =>
          refreshTicket()
            .then(() => setError(""))
            .catch((err) => setError(err.message))
        }
      />
      {success && (
        <div className="alert alert-success" role="status">
          {success}
        </div>
      )}
      <div className="detail-layout">
        <section className="panel detail-main">
          <span className="eyebrow">MAINTENANCE TICKET #{ticket.id}</span>
          <div className="detail-title-row">
            <h1>{ticket.title}</h1>
            <StatusBadge value={ticket.status} />
          </div>
          <div className="detail-meta">
            <StatusBadge value={ticket.priority} type="priority" />
            <span>{titleCase(ticket.category)}</span>
            <span>Reported {dateTime(ticket.created_at)}</span>
          </div>
          <div className="ticket-status-note"><Icon name={ticket.status === "resolved" || ticket.status === "closed" ? "check" : "clock"} /><span><strong>{titleCase(ticket.status)}</strong><small>{({open: "Your issue has been reported and is awaiting assignment.", assigned: "A team member has been assigned to your request.", in_progress: "Your maintenance request is being worked on.", resolved: "The maintenance team has marked this issue as resolved.", closed: "This maintenance ticket has been closed."})[ticket.status] || "Follow the latest updates below."}</small></span></div>
          <div className="detail-description">
            <h3>Issue description</h3>
            <p>
              {ticket.description || "No additional description was provided."}
            </p>
          </div>
          <div className="detail-info-grid">
            <div>
              <small>RESIDENCE</small>
              <strong>{ticket.property_name || "Residence"}</strong>
            </div>
            <div>
              <small>ROOM</small>
              <strong>{ticket.room_number || "—"}</strong>
            </div>
            <div>
              <small>REPORTED BY</small>
              <strong>{ticket.created_by_name || "Resident"}</strong>
            </div>
            <div>
              <small>ASSIGNED TO</small>
              <strong>{ticket.assigned_to_name || "Not assigned"}</strong>
            </div>
          </div>
          <div className="comments-section">
            <span className="eyebrow">KEEPING YOU INFORMED</span>
            <h2>Updates & comments</h2>
            {comments.length ? (
              <div className="comment-list">
                {comments.map((item, index) => {
                  const author = commentAuthor(item);
                  return (
                    <article className="comment" key={item.id ?? index}>
                      <span className="avatar">{initials(author)}</span>
                      <div className="comment-body">
                        <div className="comment-heading">
                          <strong>{author}</strong>
                          <small>
                            {titleCase(commentRole(item))} ·{" "}
                            {dateTime(item.created_at)}
                          </small>
                        </div>
                        <p>{item.body}</p>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="empty-inline">
                No updates yet. Share any extra details below, and keep the maintenance conversation in one place.
              </div>
            )}
            <form className="comment-form" onSubmit={postComment}>
              <label htmlFor="comment">Add an update</label>
              <textarea
                id="comment"
                rows="3"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder="Add a detail about the issue or ask about the repair…"
                required
                disabled={!!busy}
              />
              <button
                className="button button-dark"
                disabled={!!busy || !comment.trim()}
              >
                {busy === "comment" ? "Posting…" : "Post comment ↗"}
              </button>
            </form>
          </div>
        </section>

        <div className="detail-sidebar">
        {staff && (
          <aside className="panel manage-panel">
            <span className="eyebrow">STAFF CONTROLS</span>
            <h2>Manage ticket</h2>
            <p className="muted">
              Keep the resident informed as work progresses.
            </p>
            <form className="form-stack" onSubmit={saveChanges}>
              <label>
                Status
                <select
                  value={changes.status}
                  disabled={!!busy}
                  onChange={(event) =>
                    setChanges((previous) => ({
                      ...previous,
                      status: event.target.value,
                    }))
                  }
                >
                  {statuses.map((status) => (
                    <option key={status} value={status}>
                      {titleCase(status)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Priority
                <select
                  value={changes.priority}
                  disabled={!!busy}
                  onChange={(event) =>
                    setChanges((previous) => ({
                      ...previous,
                      priority: event.target.value,
                    }))
                  }
                >
                  {priorities.map((priority) => (
                    <option key={priority} value={priority}>
                      {titleCase(priority)}
                    </option>
                  ))}
                </select>
              </label>
              {admin && <label>
                Assign to
                <select
                  value={changes.assignedTo}
                  disabled={!!busy || staffLoading || !!staffError}
                  onChange={(event) =>
                    setChanges((previous) => ({
                      ...previous,
                      assignedTo: event.target.value,
                    }))
                  }
                >
                  <option value="">
                    Unassigned
                  </option>
                  {currentAssignee && !assignedStaffKnown && (
                    <option value={currentAssignee}>
                      {ticket.assigned_to_name || "Current assignee"} (current)
                    </option>
                  )}
                  {staffList.map((member) => (
                    <option key={member.id} value={String(member.id)}>
                      {member.name} · {titleCase(member.role)}
                    </option>
                  ))}
                </select>
              </label>}
              {admin && !staffLoading && !staffError && !staffList.length && <p className="field-hint">No maintenance person is linked to this residence. Assign one in Administration first.</p>}
              {staffLoading && (
                <p className="field-hint" role="status">
                  Loading staff members…
                </p>
              )}
              <ErrorMessage message={staffError} />
              <button
                className="button button-dark button-full"
                disabled={!!busy || !hasChanges}
              >
                {busy === "save" ? "Saving…" : "Save changes"}
              </button>
            </form>
          </aside>
        )}
        <aside className="panel ticket-help"><span className="icon-tile"><Icon name="message" /></span><h2>Keep it connected.</h2><p>Use this ticket for repair details and progress updates. Include the location and any changes to the issue.</p><div className="ticket-help-note">For an immediate safety concern, contact your residence team directly.</div></aside>
        </div>
      </div>
    </main>
  );
}
