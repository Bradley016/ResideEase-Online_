import Icon from "./Icon";
export default function SiteFooter() {
  return <footer className="app-footer"><div className="footer-inner page-wrap">
    <span className="footer-brand"><Icon name="home" /><strong>ResideEase</strong><span>Residence maintenance, made simple.</span></span>
    <details className="photo-credits"><summary>Photo credits</summary><div>
      <a href="https://studies.nwu.ac.za/studies/our-campuses" target="_blank" rel="noreferrer">Campus photograph · North-West University</a>
      <a href="https://blog.nwu.ac.za/blog/undergrad/where-futures-began-inside-nwu-vanderbijlpark-campus-open-day-2026" target="_blank" rel="noreferrer">Vaal campus Open Day photographs · NWU</a>
    </div></details>
  </div></footer>;
}
