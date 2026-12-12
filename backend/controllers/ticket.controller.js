import { pool, query } from '../database/pool.js';
import { httpError } from '../middlewares/error.js';
import { positiveId, validateAssignee } from '../services/residence.js';
const PRIORITIES=['low','medium','high','urgent'];
const STATUSES=['open','assigned','in_progress','resolved','closed'];
const isStaff=user=>['maintenance','admin'].includes(user.role);
const TICKET_SELECT=`SELECT t.*,r.room_number,r.property_id,p.name AS property_name,cu.name AS created_by_name,au.name AS assigned_to_name FROM tickets t JOIN rooms r ON r.id=t.room_id JOIN properties p ON p.id=r.property_id JOIN users cu ON cu.id=t.created_by LEFT JOIN users au ON au.id=t.assigned_to`;
const loadTicket=async(id,user,db=pool,lock=false)=>{
  const {rows}=await db.query(`${TICKET_SELECT} WHERE t.id=$1${lock?' FOR UPDATE OF t':''}`,[positiveId(id)]);
  const ticket=rows[0];
  if(!ticket) throw httpError(404,'Ticket not found');
  if(user.role==='student' && ticket.created_by!==user.id) throw httpError(403,'Forbidden');
  if(user.role==='maintenance' && ticket.property_id!==user.maintenance_property_id) throw httpError(403,'This ticket belongs to another residence');
  return ticket;
};
export const createTicket=async(req,res,next)=>{
  try {
    const {title,description,category,priority='medium'}=req.body;
    if(req.user.role==='student'&&!req.user.roster_verified)throw httpError(403,'Your account is pending residence verification. You can sign in now, but ticket reporting is available after your details are matched to the student roster.');
    const roomId=isStaff(req.user)?req.body.roomId:req.user.room_id;
    if(typeof title!=='string'||!title.trim()||!category||!roomId) throw httpError(400,'A title, category, and residence room are required');
    if(!PRIORITIES.includes(priority)) throw httpError(400,'Invalid priority');
    if(req.user.role==='maintenance') {
      const {rows}=await query('SELECT property_id FROM rooms WHERE id=$1',[positiveId(roomId)]);
      if(!rows.length || rows[0].property_id!==req.user.maintenance_property_id) throw httpError(403,'Choose a room in your assigned residence');
    }
    const {rows}=await query('INSERT INTO tickets (title,description,category,priority,room_id,created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',[title.trim(),description??null,category,priority,roomId,req.user.id]);
    res.status(201).json({success:true,data:await loadTicket(rows[0].id,req.user)});
  } catch(error){next(error);}
};
export const listTickets=async(req,res,next)=>{
  try {
    const params=[],where=[];
    const condition=(sql,value)=>{params.push(value);where.push(sql+'$'+params.length);};
    if(req.user.role==='student') condition('t.created_by = ',req.user.id);
    if(req.user.role==='maintenance') condition('r.property_id = ',req.user.maintenance_property_id);
    for(const key of ['status','priority','category']) if(req.query[key]) condition(`t.${key} = `,req.query[key]);
    if(req.query.assignedTo==='me') condition('t.assigned_to = ',req.user.id);
    const {rows}=await query(`${TICKET_SELECT} ${where.length?'WHERE '+where.join(' AND '):''} ORDER BY t.created_at DESC,t.id DESC`,params);
    res.json({success:true,data:rows});
  } catch(error){next(error);}
};
export const getTicket=async(req,res,next)=>{
  try {
    const ticket=await loadTicket(req.params.id,req.user);
    const {rows:comments}=await query('SELECT c.id,c.body,c.created_at,u.name AS author,u.role FROM ticket_comments c JOIN users u ON u.id=c.user_id WHERE c.ticket_id=$1 ORDER BY c.created_at,c.id',[ticket.id]);
    res.json({success:true,data:{...ticket,comments}});
  } catch(error){next(error);}
};
export const updateTicket=async(req,res,next)=>{
  const client=await pool.connect().catch(next);
  if(!client)return;
  try {
    const {status,priority,assignedTo}=req.body;
    if(status!==undefined&&!STATUSES.includes(status))throw httpError(400,'Invalid status');
    if(priority!==undefined&&!PRIORITIES.includes(priority))throw httpError(400,'Invalid priority');
    if(assignedTo!==undefined&&req.user.role!=='admin')throw httpError(403,'Only an administrator can assign tickets');
    await client.query('BEGIN');
    const current=await loadTicket(req.params.id,req.user,client,true);
    const assignee=assignedTo===undefined?current.assigned_to:assignedTo===null?null:await validateAssignee(client,assignedTo,current.property_id);
    let nextStatus=status??current.status;
    if(assignee && assignedTo!==undefined && !status && current.status==='open')nextStatus='assigned';
    if(!assignee && assignedTo===null && !status && current.status==='assigned')nextStatus='open';
    if(nextStatus==='assigned'&&!assignee)throw httpError(400,'Select a maintenance person before marking the ticket assigned');
    await client.query('UPDATE tickets SET status=$1,priority=$2,assigned_to=$3,updated_at=now() WHERE id=$4',[nextStatus,priority??current.priority,assignee,current.id]);
    if(assignee && assignee!==current.assigned_to) {
      await client.query('INSERT INTO notifications (user_id,ticket_id,message) VALUES ($1,$2,$3)',[assignee,current.id,`You have been assigned ticket #${current.id}: ${current.title} — ${current.property_name}, room ${current.room_number}.`]);
    }
    const updated=await loadTicket(current.id,req.user,client);
    await client.query('COMMIT');
    res.json({success:true,data:updated});
  } catch(error){await client.query('ROLLBACK');next(error);} finally{client.release();}
};
export const addComment=async(req,res,next)=>{
  try {
    const {body}=req.body;
    if(typeof body!=='string'||!body.trim())throw httpError(400,'Comment body is required');
    const ticket=await loadTicket(req.params.id,req.user);
    const {rows}=await query('INSERT INTO ticket_comments (ticket_id,user_id,body) VALUES ($1,$2,$3) RETURNING *',[ticket.id,req.user.id,body.trim()]);
    res.status(201).json({success:true,data:rows[0]});
  } catch(error){next(error);}
};
