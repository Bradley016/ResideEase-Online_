import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { dateTime } from '../utils/formatters';

export default function Notifications() {
  const {user}=useAuth(); const navigate=useNavigate();
  const [open,setOpen]=useState(false),[data,setData]=useState({items:[],unread:0}),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(null);
  const refresh=useRef(()=>{}); const container=useRef(null);
  useEffect(()=>{
    let active=true,inFlight=false;const controller=new AbortController();
    const load=async()=>{
      if(inFlight||document.hidden)return;
      inFlight=true;
      try {const result=await api.notifications({signal:controller.signal});if(active){setData(result);setError('');}}
      catch(err){if(active&&!controller.signal.aborted)setError('Notifications could not be loaded. Please retry.');}
      finally{inFlight=false;if(active)setLoading(false);}
    };
    refresh.current=load;setData({items:[],unread:0});setLoading(true);load();
    const timer=setInterval(load,30000);
    window.addEventListener('focus',load);document.addEventListener('visibilitychange',load);
    return()=>{active=false;controller.abort();clearInterval(timer);window.removeEventListener('focus',load);document.removeEventListener('visibilitychange',load);};
  },[user.id,user.maintenance_property_id]);
  useEffect(()=>{
    if(!open)return;
    const close=event=>{if(!container.current?.contains(event.target))setOpen(false);};
    const escape=event=>{if(event.key==='Escape'){setOpen(false);container.current?.querySelector('button')?.focus();}};
    document.addEventListener('pointerdown',close);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',escape);};
  },[open]);
  async function view(item){
    setBusy(item.id);
    try{if(!item.read_at)await api.readNotification(item.id);setOpen(false);navigate('/tickets/'+item.ticket_id);refresh.current();}
    catch{setError('Could not open this notification. Please try again.');}
    finally{setBusy(null);}
  }
  return <div className="notifications" ref={container}>
    <button type="button" className="notification-toggle" aria-label={`Notifications${data.unread ? `, ${data.unread} unread` : ''}`} aria-expanded={open} aria-controls="notification-panel" onClick={()=>{setOpen(value=>!value);refresh.current();}}>
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
      {data.unread>0&&<span className="notification-count">{data.unread>99?'99+':data.unread}</span>}
    </button>
    {open&&<section id="notification-panel" className="notification-panel" aria-label="Notifications"><div className="notification-heading"><h2>Notifications</h2><button type="button" className="text-button" onClick={()=>refresh.current()}>Refresh</button></div><p className="field-hint">Ticket assignments · checks every 30 seconds while open</p>
      {error&&<p className="alert alert-error" role="alert">{error}</p>}
      {loading?<p className="muted" role="status">Loading notifications…</p>:data.items.length?<ul>{data.items.map(item=><li key={item.id}><button type="button" className={`notification-item${item.read_at?'':' notification-unread'}`} disabled={busy!==null} onClick={()=>view(item)}><strong>{item.read_at?'Ticket assignment':'New ticket assignment'}</strong><span>{item.message}</span><small>{dateTime(item.created_at)}{busy===item.id?' · Opening…':''}</small></button></li>)}</ul>:<p className="muted">No assignments yet. New ticket assignments will appear here.</p>}
    </section>}
    <span className="sr-only" role="status">{data.unread>0?`${data.unread} unread ticket assignment notifications`:''}</span>
  </div>;
}
