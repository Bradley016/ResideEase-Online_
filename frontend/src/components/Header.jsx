import Notifications from "./Notifications";
import ThemeToggle from "./ThemeToggle";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { initials, titleCase } from "../utils/formatters";

export default function Header() {
  const { user, signOut } = useAuth();
  return (
    <header className="site-header">
      <Link
        className="brand"
        to={user ? "/dashboard" : "/"}
        aria-label="ResideEase home"
      >
        <span className="brand-mark">r<span>.</span></span>
        <span>
          <strong>ResideEase</strong>
          <small>RESIDENCE MAINTENANCE</small>
        </span>
      </Link>
      <nav className="header-nav" aria-label="Main navigation">
        <ThemeToggle />
        {user ? (
          <>
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/dashboard">Tickets</NavLink>
            {user.role === "admin" && (
              <NavLink to="/admin">Administration</NavLink>
            )}
            {user.role === "maintenance" && <Notifications />}
            <div className="user-chip">
              <span className="avatar">{initials(user.name)}</span>
              <span className="user-meta">
                <strong>{user.name}</strong>
                <small>{titleCase(user.role)}</small>
              </span>
            </div>
            <button
              className="button button-outline button-small"
              onClick={signOut}
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <NavLink to="/">Home</NavLink>
            <NavLink to="/sign-in">Sign in</NavLink>
            <Link className="button button-yellow button-small" to="/sign-up">
              Create account
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}
