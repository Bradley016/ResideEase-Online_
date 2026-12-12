import Icon from "./Icon";
export default function AuthVisual({ recovery = false, students = false }) {
  return <aside className="auth-aside campus-auth">
    <img className="auth-campus-photo" src={students ? "/home-images/nwu-vaal-community.jpeg" : "/home-images/nwu-vaal-campus.png"} alt={students ? "Students and visitors attending an Open Day session at NWU Vanderbijlpark" : "NWU Vanderbijlpark campus building in the evening"} width={students ? 1140 : 570} height={students ? 758 : 379} />
    <div className="auth-visual-content">
      <h1>{recovery ? <>A little help.<br />A fresh <span>start.</span></> : <>Your residence.<br />Our shared <span>care.</span></>}</h1>
      <p>{recovery ? "Get back to your maintenance requests with help from your residence administrator." : "A leaking tap, a faulty light, a repair that matters. Let’s take care of it, together."}</p>
      <div className="auth-promise"><Icon name="ticket" /><span>Report an issue</span><span>·</span><span>Follow the repair</span></div>
    </div>
    <div className="auth-visual-caption">North-West University · Vanderbijlpark</div>
  </aside>;
}

