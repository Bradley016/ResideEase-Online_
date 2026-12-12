import { Navigate, Outlet, useLocation } from "react-router-dom";
import { getToken } from "../api";
import { useAuth } from "../context/AuthContext";
import ErrorMessage from "./ErrorMessage";
import LoadingState from "./LoadingState";

export default function ProtectedRoute({ roles }) {
  const { user, authLoading, authError, refreshUser } = useAuth();
  const location = useLocation();

  if (authLoading)
    return (
      <main className="page-wrap">
        <LoadingState label="Checking your session" />
      </main>
    );
  if (!user && authError && getToken()) {
    return (
      <main className="page-wrap">
        <section className="panel session-error">
          <h2>Could not load your account</h2>
          <ErrorMessage
            message={authError}
            onRetry={() => refreshUser().catch(() => {})}
          />
        </section>
      </main>
    );
  }
  if (!user)
    return (
      <Navigate to="/sign-in" replace state={{ from: location.pathname }} />
    );
  if (roles && !roles.includes(user.role))
    return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
