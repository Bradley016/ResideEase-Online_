import Icon from "../components/Icon";
import CampusBanner from "../components/CampusBanner";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import StatusBadge from "../components/StatusBadge";
import LoadingState from "../components/LoadingState";
import ErrorMessage from "../components/ErrorMessage";
import { dateTime, titleCase } from "../utils/formatters";

const categories = [
  "plumbing",
  "electrical",
  "furniture",
  "appliances",
  "internet",
  "cleaning",
  "other",
];
const priorities = ["low", "medium", "high", "urgent"];
const statuses = ["open", "assigned", "in_progress", "resolved", "closed"];
const initialFilters = {
  status: "",
  priority: "",
  category: "",
  assignedTo: "",
};
const initialForm = {
  title: "",
  category: "plumbing",
  priority: "medium",
  description: "",
};

function TicketRows({ tickets, staff, searching = false }) {
  if (!tickets.length)
    return (
      <div className="empty-state">
        <span><Icon name={searching ? "search" : "ticket"} size={24} /></span>
        <h3>{searching ? "No matching tickets" : "No maintenance tickets yet"}</h3>
        <p>{searching ? "Try another title, ticket number, or residence name." : "Your maintenance requests will appear here. Report an issue whenever something needs attention."}</p>
      </div>
    );

  return (
    <div className="ticket-list">
      {tickets.map((ticket) => (
        <Link
          to={`/tickets/${ticket.id}`}
          className="ticket-row"
          key={ticket.id}
        >
          <span className="ticket-symbol"><Icon name="tool" /></span>
          <span className="ticket-main">
            <strong>{ticket.title}</strong><span className="ticket-reference">#{ticket.id} · {titleCase(ticket.category)}</span>
            <small>
              {staff && (
                <>
                  Reported by {ticket.created_by_name || "Unknown student"}{" "}
                  ·{" "}
                </>
              )}
              {ticket.property_name || "Residence"} · Room{" "}
              {ticket.room_number || "—"} · {dateTime(ticket.created_at)}
            </small>
            <span className="ticket-mobile-badges">
              <StatusBadge value={ticket.status} />
              <StatusBadge value={ticket.priority} type="priority" />
            </span>
          </span>
          <span className="ticket-badges">
            <StatusBadge value={ticket.status} />
            <StatusBadge value={ticket.priority} type="priority" />
          </span>
          <span className="row-arrow" aria-hidden="true">
            ↗
          </span>
        </Link>
      ))}
    </div>
  );
}

function StatCard({ label, value, detail, highlighted = false, icon = "ticket" }) {
  return (
    <div className={`stat-card${highlighted ? " stat-highlight" : ""}`}>
      <span className="stat-label">{label}<Icon name={icon} size={19} /></span>
      <strong>{value === null ? "—" : String(value).padStart(2, "0")}</strong>
      <small>{detail}</small>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const staff = ["maintenance", "admin"].includes(user.role);
  const [search, setSearch] = useState("");
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState(initialFilters);
  const [reloadKey, setReloadKey] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const reload = () => setReloadKey((value) => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    api
      .tickets(staff ? filters : undefined, { signal: controller.signal })
      .then((result) => {
        if (!Array.isArray(result))
          throw new Error("The server returned an invalid ticket list.");
        if (!controller.signal.aborted) setTickets(result);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setTickets([]);
        setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [staff, filters, reloadKey]);

  const setFilter = (event) => {
    const { name, value } = event.target;
    setFilters((previous) => ({ ...previous, [name]: value }));
  };
  const updateForm = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  async function createTicket(event) {
    event.preventDefault();
    if (staff) return;
    setFormError("");
    setFormSuccess("");
    setBusy(true);
    try {
      if (!form.title.trim()) throw new Error("Please enter a ticket title.");
      await api.createTicket({ ...form, title: form.title.trim() });
      setForm(initialForm);
      setShowForm(false);
      setFormSuccess("Your maintenance request was submitted successfully.");
      reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const counts = {
    total: tickets.length,
    open: tickets.filter((ticket) => ticket.status === "open").length,
    active: tickets.filter((ticket) =>
      ["open", "assigned", "in_progress"].includes(ticket.status),
    ).length,
    inProgress: tickets.filter((ticket) => ticket.status === "in_progress")
      .length,
    resolved: tickets.filter((ticket) =>
      ["resolved", "closed"].includes(ticket.status),
    ).length,
  };
  const matchingTickets = tickets.filter(ticket => [ticket.id, ticket.title, ticket.category, ticket.property_name, ticket.room_number, ticket.created_by_name].some(value => String(value ?? "").toLowerCase().includes(search.trim().toLowerCase())));
  const value = (key) => (loading || error ? null : counts[key]);

  return (
    <main className="page-wrap dashboard-page">
      <section className="dashboard-heading">
        <div>
          <span className="eyebrow">
            {staff ? "MAINTENANCE WORKSPACE" : "YOUR MAINTENANCE WORKSPACE"}
          </span>
          <h1>
            {staff ? (
              (user.role === "maintenance" ? "Residence tickets" : "All tickets")
            ) : (
              <>
                Hello, <span>{(user.name || "there").split(" ")[0]}.</span>
              </>
            )}
          </h1>
          <p>
            {staff
              ? "Review requests, manage progress, and keep residents informed."
              : "Your maintenance requests, all in one place."}
          </p>
        </div>
        {!staff && user.roster_verified && (
          <button
            className="button button-dark"
            aria-expanded={showForm}
            aria-controls="report-issue-form"
            onClick={() => {
              setShowForm((value) => !value);
              setFormError("");
            }}
          >
            <Icon name={showForm ? "ticket" : "plus"} size={18} />{showForm ? "Cancel report" : "Report an issue"}
          </button>
        )}
      </section>

      {user.role === "maintenance" && <div className="maintenance-residence-note" role="status">{user.maintenance_property_name ? `Your assigned residence: ${user.maintenance_property_name}` : "Your account has no residence assigned yet. Ask your administrator to link your maintenance account to a residence."}</div>}
      {user.role === "student" && !user.roster_verified && (
        <div className="maintenance-residence-note" role="status">
          Your account is active, but residence verification is pending. You can sign in now; ticket reporting will be available after the administrator uploads the student roster and your details are matched.
        </div>
      )}
      <CampusBanner staff={staff} />
      <div
        className={`stats-grid${staff ? " stats-grid-four" : ""}`}
        aria-live="polite"
      >
        {staff ? (
          <>
            <StatCard
              label="Total tickets"
              value={value("total")}
              detail="Based on current filters"
            />
            <StatCard
              label="Open tickets"
              value={value("open")}
              detail="Status: open"
              highlighted
            />
            <StatCard
              icon="tool"
              label="In-progress tickets"
              value={value("inProgress")}
              detail="Status: in progress"
            />
            <StatCard
              icon="check"
              label="Resolved / closed"
              value={value("resolved")}
              detail="Completed requests"
            />
          </>
        ) : (
          <>
            <StatCard
              label="Your tickets"
              value={value("total")}
              detail="All your requests"
            />
            <StatCard
              icon="clock"
              label="Active requests"
              value={value("active")}
              detail="Open, assigned or in progress"
              highlighted
            />
            <StatCard
              icon="check"
              label="Resolved / closed"
              value={value("resolved")}
              detail="Requests completed"
            />
          </>
        )}
      </div>

      {!staff && formSuccess && (
        <div className="alert alert-success" role="status">
          {formSuccess}
        </div>
      )}
      {!staff && showForm && (
        <section id="report-issue-form" className="panel report-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">NEW MAINTENANCE REQUEST</span>
              <h2>What needs attention?</h2><p className="muted">Add enough detail to help the team understand the repair.</p>
            </div>
          </div>
          <ErrorMessage message={formError} />
          <form className="form-grid" onSubmit={createTicket}>
            <label className="span-2">
              Issue title
              <input
                name="title"
                value={form.title}
                onChange={updateForm}
                required
                maxLength="140"
                placeholder="e.g. Leaking tap in bathroom"
              />
            </label>
            <label>
              Category
              <select
                name="category"
                value={form.category}
                onChange={updateForm}
              >
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {titleCase(category)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select
                name="priority"
                value={form.priority}
                onChange={updateForm}
              >
                {priorities.map((priority) => (
                  <option key={priority} value={priority}>
                    {titleCase(priority)}
                  </option>
                ))}
              </select>
            </label>
            <label className="span-2">
              Describe the issue
              <textarea
                name="description"
                rows="4"
                value={form.description}
                onChange={updateForm}
                placeholder="Share details that could help the maintenance team."
              />
            </label>
            <p className="form-tip span-2">Include the exact location, when the issue started, and how it affects your room. For an immediate safety concern, contact your residence team directly.</p>
            <div className="span-2 form-actions">
              <button className="button button-dark" disabled={busy}>
                {busy ? "Submitting…" : "Submit request ↗"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel tickets-panel">
        <div className="panel-heading">
          <div>
            <span className="eyebrow">
              {staff ? "RESIDENCE REQUESTS" : "YOUR REQUEST HISTORY"}
            </span>
            <h2>{staff ? "All tickets" : "Your tickets"}</h2>
          </div>
          <button
            className="button button-outline button-small"
            type="button"
            disabled={loading}
            onClick={reload}
          >
            ↻ Refresh
          </button>
        </div>
        <div className="ticket-search-bar"><label className="ticket-search"><Icon name="search" size={18} /><span className="sr-only">Search tickets</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by title, ticket number, or residence…" /></label><span className="ticket-result-count" role="status">{loading ? "Loading tickets…" : error ? "Tickets unavailable" : `${matchingTickets.length} ${matchingTickets.length === 1 ? "ticket" : "tickets"}`}</span></div>
        {staff && (
          <div className="filter-bar">
            <label>
              Status
              <select name="status" value={filters.status} onChange={setFilter}>
                <option value="">All statuses</option>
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
                name="priority"
                value={filters.priority}
                onChange={setFilter}
              >
                <option value="">All priorities</option>
                {priorities.map((priority) => (
                  <option key={priority} value={priority}>
                    {titleCase(priority)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Category
              <select
                name="category"
                value={filters.category}
                onChange={setFilter}
              >
                <option value="">All categories</option>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {titleCase(category)}
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-check">
              <input
                type="checkbox"
                checked={filters.assignedTo === "me"}
                onChange={(event) =>
                  setFilters((previous) => ({
                    ...previous,
                    assignedTo: event.target.checked ? "me" : "",
                  }))
                }
              />{" "}
              Assigned to me
            </label>
          </div>
        )}
        <ErrorMessage message={error} onRetry={reload} />
        {loading ? (
          <LoadingState label="Loading tickets" />
        ) : (
          !error && <TicketRows tickets={matchingTickets} staff={staff} searching={Boolean(search.trim())} />
        )}
      </section>
    </main>
  );
}
