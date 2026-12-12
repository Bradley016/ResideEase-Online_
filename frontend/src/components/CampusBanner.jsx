export default function CampusBanner({ staff = false }) {
  return <section className="campus-banner" aria-label="Residence maintenance guidance">
    <div className="campus-banner-copy">
      <span className="eyebrow">RESIDENCE MAINTENANCE</span>
      <h2>{staff ? "Every repair starts with a clear update." : "Your space deserves a little care."}</h2>
      <p>{staff ? "Review the issue, update its status, and keep the resident informed." : "Tell us what needs attention. Follow your ticket and stay in touch with the maintenance team."}</p>
    </div>
    <img src="/home-images/nwu-vaal-campus.png" alt="Evening light on the NWU Vanderbijlpark campus" width="570" height="379" loading="lazy" />
  </section>;
}

