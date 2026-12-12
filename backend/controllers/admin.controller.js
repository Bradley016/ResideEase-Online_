import { positiveId, validateResidence } from '../services/residence.js';
import bcrypt from 'bcryptjs';
import { pool, query } from '../database/pool.js';
import { httpError } from '../middlewares/error.js';

export const createProperty = async (req, res, next) => {
  try {
    if (!req.body.name) throw httpError(400, 'Name is required');
    const { rows } = await query('INSERT INTO properties (name) VALUES ($1) RETURNING *', [req.body.name]);
    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) { next(err); }
};

export const createRoom = async (req, res, next) => {
  try {
    const { propertyId, roomNumber } = req.body;
    if (!propertyId || !roomNumber) throw httpError(400, 'propertyId and roomNumber are required');
    const { rows } = await query(
      'INSERT INTO rooms (property_id, room_number) VALUES ($1,$2) RETURNING *',
      [propertyId, roomNumber]
    );
    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) { next(err); }
};

export const createStaff = async (req,res,next) => {
  try {
    const {name,email,password,role,propertyId}=req.body;
    if (!['maintenance','admin'].includes(role) || typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !email.includes('@') || typeof password !== 'string' || password.length < 8) throw httpError(400,'Enter a name, email, password of at least 8 characters, and a valid staff role');
    const residence = role === 'maintenance' ? await validateResidence(pool, propertyId) : null;
    const hash=await bcrypt.hash(password,10);
    const {rows}=await query('INSERT INTO users (name,email,password_hash,role,maintenance_property_id) VALUES ($1,lower($2),$3,$4,$5) RETURNING id,name,email,role,maintenance_property_id',[name.trim(),email.trim(),hash,role,residence]);
    res.status(201).json({success:true,data:rows[0]});
  } catch(error) {next(error);}
};

export const listProperties = async (req,res,next) => {
  try {
    const {rows}=await query(`SELECT p.id,p.name,u.id AS maintenance_staff_id,u.name AS maintenance_staff_name FROM properties p LEFT JOIN users u ON u.maintenance_property_id=p.id AND u.role='maintenance' ORDER BY p.name`);
    res.json({success:true,data:rows});
  } catch(error) {next(error);}
};

export const assignStaffResidence = async (req,res,next) => {
  const client=await pool.connect().catch(next);
  if(!client) return;
  try {
    await client.query('BEGIN');
    const staffId=positiveId(req.params.id);
    const propertyId=req.body.propertyId === null ? null : await validateResidence(client,req.body.propertyId);
    const {rows}=await client.query('SELECT id,role FROM users WHERE id=$1 FOR UPDATE',[staffId]);
    if(!rows.length || rows[0].role !== 'maintenance') throw httpError(400,'Choose a maintenance staff member');
    const {rows:active}=await client.query(`SELECT 1 FROM tickets t JOIN rooms r ON r.id=t.room_id WHERE t.assigned_to=$1 AND t.status NOT IN ('resolved','closed') AND ($2::int IS NULL OR r.property_id<>$2) LIMIT 1`,[staffId,propertyId]);
    if(active.length) throw httpError(409,'Reassign or complete this staff member’s active tickets before moving them to another residence');
    const {rows:updated}=await client.query('UPDATE users SET maintenance_property_id=$1 WHERE id=$2 RETURNING id,name,email,role,maintenance_property_id',[propertyId,staffId]);
    await client.query('COMMIT');
    res.json({success:true,data:updated[0]});
  } catch(error) {await client.query('ROLLBACK');next(error);} finally {client.release();}
};

// Public so the sign-up form can offer a room picker.
export const listRooms = async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT r.id, r.room_number, p.id AS property_id, p.name AS property_name
       FROM rooms r JOIN properties p ON p.id = r.property_id
       ORDER BY p.name, r.room_number`
    );
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};

export const listStaff = async (req,res,next) => {
  try {
    const params=[]; const where=["u.role IN ('maintenance','admin')"];
    if(req.user.role === 'maintenance') {params.push(req.user.id);where.push('u.id=$'+params.length);}
    if(req.query.propertyId) {params.push(positiveId(req.query.propertyId));where.push('u.maintenance_property_id=$'+params.length);where.push("u.role='maintenance'");}
    const {rows}=await query(`SELECT u.id,u.name,u.email,u.role,u.maintenance_property_id,p.name AS maintenance_property_name FROM users u LEFT JOIN properties p ON p.id=u.maintenance_property_id WHERE ${where.join(' AND ')} ORDER BY u.name`,params);
    res.json({success:true,data:rows});
  } catch(error) {next(error);}
};

