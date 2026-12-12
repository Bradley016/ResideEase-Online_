import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Icon from "./Icon";

export default function SiteFooter() {
  const { user } = useAuth();

  return (
    <footer className="app-footer">
      <div className="footer-inner page-wrap">
        <div className="footer-main">
          <div className="footer-about">
            <Link
              className="footer-brand"
              to={user ? "/dashboard" : "/"}
              aria-label="ResideEase home"
            >
              <span className="footer-brand-mark"><Icon name="home" /></span>
              <span className="footer-brand-name">ResideEase</span>
            </Link>
            <p>Making residence life better, one repair at a time.</p>
            <span className="footer-purpose">RESIDENCE MAINTENANCE, MADE SIMPLE</span>
          </div>

          <nav className="footer-links" aria-label="Footer navigation">
            <h2>Explore</h2>
            <Link to="/">Home</Link>
            {user ? (
              <>
                <Link to="/dashboard">Maintenance tickets</Link>
                {user.role === "admin" && <Link to="/admin">Administration</Link>}
              </>
            ) : (
              <>
                <Link to="/sign-in">Sign in</Link>
                <Link to="/sign-up">Create an account</Link>
              </>
            )}
          </nav>

          <div className="footer-resources">
            <h2>Image credits</h2>
            <a href="https://studies.nwu.ac.za/studies/our-campuses" target="_blank" rel="noreferrer">
              NWU campus photography
            </a>
            <a href="https://blog.nwu.ac.za/blog/undergrad/where-futures-began-inside-nwu-vanderbijlpark-campus-open-day-2026" target="_blank" rel="noreferrer">
              Vaal campus Open Day
            </a>
          </div>
        </div>

        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} ResideEase</span>
          <span>Built for better campus living.</span>
        </div>
      </div>
    </footer>
  );
}
