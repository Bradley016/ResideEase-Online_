import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Icon from "../components/Icon";
import "./HomePhotos.css";
const steps = [
  { icon: "ticket", title: "Report the issue", body: "A leaking tap or a faulty light? Add the category, priority, and details so the team knows what needs attention." },
  { icon: "clock", title: "Follow the progress", body: "See whether your ticket is open, assigned, or in progress. Your request stays in one place." },
  { icon: "message", title: "Stay in the loop", body: "Read maintenance updates and add a comment when you have more information to share." },
];
export default function Home() {
  const { user } = useAuth();
  const destination = user ? "/dashboard" : "/sign-in";
  return <main className="home-with-photos">
    <section className="home-hero">
      <div className="home-hero-copy">
        <h1>A better space.<br />A little less<br /><span>to worry about.</span></h1>
        <p>Residence maintenance, made simple. Report an issue, follow the repair, and stay connected with the team caring for your space.</p>
        <div className="hero-actions"><Link className="button button-dark" to={destination}>{user ? "Go to your tickets" : "Report a maintenance issue"}<Icon name="arrow" size={18} /></Link><a className="button button-outline" href="#how-it-works">How it works <span aria-hidden="true">↓</span></a></div>
        <div className="home-hero-note"><span className="icon-tile"><Icon name="shield" /></span><span><strong>For your room. For your peace of mind.</strong><small>One place for residence repairs and updates.</small></span></div>
      </div>
      <div className="home-hero-media">
        <img className="home-students-photo" src="/home-images/nwu-vaal-open-day.jpeg" alt="Students and visitors at NWU Vanderbijlpark campus Open Day" width="1140" height="758" fetchPriority="high" />
        <div className="hero-care-card"><span className="icon-tile"><Icon name="tool" size={22} /></span><div><strong>Small repairs. Better days.</strong><p>Your maintenance journey starts here.</p></div></div>
      </div>
    </section>
    <div className="home-purpose-strip"><span><Icon name="ticket" /> Simple issue reporting</span><span><Icon name="clock" /> Clear ticket statuses</span><span><Icon name="message" /> Updates in one place</span></div>
    <section id="how-it-works" className="home-process page-wrap">
      <div className="home-section-heading"><div><span className="eyebrow">LESS BACK-AND-FORTH. MORE CLARITY.</span><h2>From “something’s wrong”<br />to “it’s taken care of”.</h2></div><p>Maintenance should feel manageable. Here’s how to get the right details to your residence team.</p></div>
      <div className="home-step-grid">{steps.map((step, i) => <article key={step.title} className="home-step"><div className="home-step-top"><span className="icon-tile"><Icon name={step.icon} size={24} /></span><span className="step-index">0{i + 1}</span></div><h3>{step.title}</h3><p>{step.body}</p></article>)}</div>
    </section>
    <section className="home-campus-section page-wrap">
      <figure className="home-campus-photo"><img src="/home-images/nwu-vaal-campus.png" alt="NWU Vanderbijlpark campus building with warmly lit windows at sunset" width="570" height="379" loading="lazy" /><figcaption><Icon name="pin" size={15} /> North-West University · Vanderbijlpark</figcaption></figure>
      <div className="home-campus-copy"><span className="eyebrow">YOUR RESIDENCE. YOUR EVERYDAY.</span><h2>More headspace<br />for student life.</h2><p>A comfortable room makes a difference. ResideEase helps you raise maintenance concerns and keep track of the response, so there’s one less thing on your mind.</p><ul><li><Icon name="check" /> Report plumbing, electrical, furniture, and other issues.</li><li><Icon name="check" /> Follow the status of each maintenance request.</li><li><Icon name="check" /> Keep the conversation attached to your ticket.</li></ul><Link className="home-text-link" to={destination}>View your maintenance workspace <Icon name="arrow" size={18} /></Link></div>
    </section>
    <section className="home-final-cta page-wrap"><span className="icon-tile"><Icon name="home" size={28} /></span><span className="eyebrow">A LITTLE CARE GOES A LONG WAY</span><h2>Something need fixing?<br />Let’s start with a ticket.</h2><p>Your residence maintenance team can help when they know what’s wrong.</p><Link className="button button-dark" to={destination}>{user ? "Open maintenance tickets" : "Sign in to report an issue"}<Icon name="arrow" size={18} /></Link>{!user && <small>New here? <Link to="/sign-up">Create your student account</Link></small>}</section>
  </main>;
}

