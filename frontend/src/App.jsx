import { Navigate, Route, Routes } from "react-router-dom";
import SiteFooter from "./components/SiteFooter";
import ScrollToTop from "./components/ScrollToTop";
import Header from "./components/Header";
import ProtectedRoute from "./components/ProtectedRoute";
import Home from "./pages/Home";
import SignIn from "./pages/SignIn";
import SignUp from "./pages/SignUp";
import ForgotPassword from "./pages/ForgotPassword";
import Dashboard from "./pages/Dashboard";
import TicketDetail from "./pages/TicketDetail";
import AdminPanel from "./pages/AdminPanel";
import { useAuth } from "./context/AuthContext";

export default function App() {
  const { user } = useAuth();
  return (
    <>
      <ScrollToTop />
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Header />
      <div id="main-content" tabIndex={-1}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route
          path="/sign-in"
          element={user ? <Navigate to={user.role === "admin" ? "/admin" : "/dashboard"} replace /> : <SignIn />}
        />
        <Route
          path="/sign-up"
          element={user ? <Navigate to="/dashboard" replace /> : <SignUp />}
        />
        <Route
          path="/forgot-password"
          element={
            user ? <Navigate to="/dashboard" replace /> : <ForgotPassword />
          }
        />
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/tickets/:id" element={<TicketDetail />} />
        </Route>
        <Route element={<ProtectedRoute roles={["admin"]} />}>
          <Route path="/admin" element={<AdminPanel />} />
        </Route>
        <Route
          path="*"
          element={
            <main className="page-wrap not-found">
              <span className="eyebrow">404 · PAGE NOT FOUND</span>
              <h1>That page isn't here.</h1>
              <p>The link may be incorrect or the page may have moved.</p>
              <a className="button button-dark" href="/">
                Return home ↗
              </a>
            </main>
          }
        />
      </Routes>
      </div>
      <SiteFooter />
    </>
  );
}
