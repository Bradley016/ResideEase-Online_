import AuthVisual from "../components/AuthVisual";
import { Link } from 'react-router-dom';

export default function ForgotPassword() {
  return (
    <main className="auth-layout">
      <AuthVisual recovery />
      <section className="auth-card">
        <span className="eyebrow">FORGOT YOUR PASSWORD</span>
        <h2>Reset your password</h2>
        <p className="muted">Contact your residence administrator to verify your identity and reset your account password.</p>
        <div className="recovery-note">
          <strong>What to have ready</strong>
          <p>Your full name, account email address, residence or property, and room number.</p>
        </div>
        <Link className="button button-dark button-full" to="/sign-in">Back to sign in <span>↗</span></Link>
      </section>
    </main>
  );
}
