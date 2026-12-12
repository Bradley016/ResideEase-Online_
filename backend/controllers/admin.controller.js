import { positiveId, validateResidence } from '../services/residence.js';
import bcrypt from 'bcryptjs';
import { pool, query } from '../database/pool.js';
import { httpError } from '../middlewares/error.js';
import { normalizeRosterKey, parseStudentRoster } from '../services/student-roster.js';

export const createProperty = async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim().replace(/\s+/g, ' ') : '';
    const roomCount = Number(req.body.roomCount);
    if (!name || !Number.isSafeInteger(roomCount) || roomCount < 1 || roomCount > 10000) {
      throw httpError(400, 'Enter a property name and a room count between 1 and 10000');
    }
    const normalizedName = name.toLocaleLowerCase('en-US');
    const { rows: existing } = await query(
      "SELECT id FROM properties WHERE lower(regexp_replace(trim(name), '[[:space:]]+', ' ', 'g'))=$1 LIMIT 1",
      [normalizedName]
    );
    if (existing.length) throw httpError(409, 'A residence with this name already exists');
    const { rows } = await query(
      'INSERT INTO properties (name,room_count) VALUES ($1,$2) RETURNING *',
      [name, roomCount]
    );
    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) {
    if (err.code === '23505') return next(httpError(409, 'A residence with this name already exists'));
    next(err);
  }
};

export const createRoom = async (req, res, next) => {
  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    const { propertyId, roomNumber } = req.body;
    if (!roomNumber || typeof roomNumber !== 'string' || !roomNumber.trim()) throw httpError(400, 'propertyId and roomNumber are required');
    await client.query('BEGIN');
    const id = positiveId(propertyId);
    const { rows: properties } = await client.query(
      'SELECT id,room_count FROM properties WHERE id=$1 FOR UPDATE',
      [id]
    );
    if (!properties.length) throw httpError(404, 'Property not found');
    const { rows: countRows } = await client.query(
      'SELECT count(*)::int AS count FROM rooms WHERE property_id=$1',
      [id]
    );
    if (countRows[0].count >= properties[0].room_count) {
      throw httpError(409, 'This property already has its full room capacity');
    }
    const { rows } = await client.query(
      'INSERT INTO rooms (property_id, room_number) VALUES ($1,$2) RETURNING *',
      [id, roomNumber.trim()]
    );
    await client.query('COMMIT');
    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally { client.release(); }
};

export const createStaff = async (req,res,next) => {
  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    const {name,email,password,role,propertyId}=req.body;
    await client.query('BEGIN');
    if (!['maintenance','admin'].includes(role) || typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !email.includes('@') || typeof password !== 'string' || password.length < 8) throw httpError(400,'Enter a name, email, password of at least 8 characters, and a valid staff role');
    const residence = role === 'maintenance' ? await validateResidence(client, propertyId) : null;
    const hash=await bcrypt.hash(password,10);
    const {rows}=await client.query('INSERT INTO users (name,email,password_hash,role,maintenance_property_id) VALUES ($1,lower($2),$3,$4,$5) RETURNING id,name,email,role,maintenance_property_id',[name.trim(),email.trim(),hash,role,residence]);
    const user = rows[0];
    const loginNumber = `${role === 'admin' ? 'ADM' : 'STAFF'}-${String(user.id).padStart(6,'0')}`;
    const {rows:conflicts}=await client.query(
      'SELECT 1 FROM users WHERE id<>$1 AND upper(student_number)=upper($2) LIMIT 1',
      [user.id,loginNumber]
    );
    if(conflicts.length) throw httpError(409,'Could not generate a unique staff login number. Please try again.');
    const {rows:updated}=await client.query(
      'UPDATE users SET login_number=$1 WHERE id=$2 RETURNING id,name,email,role,login_number,maintenance_property_id',
      [loginNumber,user.id]
    );
    await client.query('COMMIT');
    res.status(201).json({success:true,data:updated[0]});
  } catch(error) {await client.query('ROLLBACK');next(error);}
  finally {client.release();}
};

export const listProperties = async (req,res,next) => {
  try {
    const {rows}=await query(`SELECT p.id,p.name,p.room_count,u.id AS maintenance_staff_id,u.name AS maintenance_staff_name FROM properties p LEFT JOIN users u ON u.maintenance_property_id=p.id AND u.role='maintenance' ORDER BY p.name`);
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
      `SELECT r.id, r.room_number, p.id AS property_id, p.name AS property_name,
              NOT EXISTS (
                SELECT 1 FROM users u WHERE u.room_id = r.id AND u.role = 'student'
              ) AS available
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
    const {rows}=await query(`SELECT u.id,u.name,u.email,u.role,u.login_number,u.maintenance_property_id,p.name AS maintenance_property_name FROM users u LEFT JOIN properties p ON p.id=u.maintenance_property_id WHERE ${where.join(' AND ')} ORDER BY u.name`,params);
    res.json({success:true,data:rows});
  } catch(error) {next(error);}
};

export const listStudents = async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT u.id,u.name,u.email,u.student_number,u.roster_verified,u.residence_id,
              p.name AS residence_name,u.created_at
       FROM users u LEFT JOIN properties p ON p.id=u.residence_id
       WHERE u.role='student' ORDER BY u.name`
    );
    res.json({ success: true, data: rows });
  } catch (error) { next(error); }
};

export const deleteUser = async (req, res, next) => {
  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    const userId = positiveId(req.params.id);
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT id,role FROM users WHERE id=$1 FOR UPDATE',
      [userId]
    );
    if (!rows.length) throw httpError(404, 'Account not found');
    const user = rows[0];
    if (!['student', 'maintenance'].includes(user.role)) {
      throw httpError(400, 'Only student and maintenance accounts can be deleted');
    }

    await client.query('DELETE FROM ticket_comments WHERE user_id=$1', [userId]);
    await client.query('DELETE FROM tickets WHERE created_by=$1', [userId]);
    await client.query('UPDATE tickets SET assigned_to=NULL WHERE assigned_to=$1', [userId]);
    await client.query('DELETE FROM users WHERE id=$1', [userId]);
    await client.query('COMMIT');
    res.json({ success: true, data: { id: user.id, role: user.role } });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};

export const importStudentRoster = async (req, res, next) => {
  let records;
  try {
    records = await parseStudentRoster(req.body, req.get('content-type'));
  } catch (error) {
    return next(error);
  }

  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    await client.query('BEGIN');
    const propertyNames = [...new Set(records.map(record => normalizeRosterKey(record.residence)))];
    const { rows: propertyRows } = await client.query(
      'SELECT id,name,room_count FROM properties WHERE lower(name)=ANY($1::text[]) FOR UPDATE',
      [propertyNames]
    );
    const properties = new Map(propertyRows.map(property => [normalizeRosterKey(property.name), property]));
    const missingProperty = propertyNames.find(name => !properties.has(name));
    if (missingProperty) throw httpError(400, `Residence "${missingProperty}" does not exist`);

    const propertyIds = [...properties.values()].map(property => property.id);
    const { rows: existingRooms } = await client.query(
      'SELECT id,property_id,room_number FROM rooms WHERE property_id=ANY($1::int[]) ORDER BY id',
      [propertyIds]
    );
    const roomMaps = new Map();
    const roomCounts = new Map();
    for (const room of existingRooms) {
      const propertyRooms = roomMaps.get(room.property_id) || new Map();
      propertyRooms.set(normalizeRosterKey(room.room_number), room.id);
      roomMaps.set(room.property_id, propertyRooms);
      roomCounts.set(room.property_id, (roomCounts.get(room.property_id) || 0) + 1);
    }

    const requestedRooms = new Map();
    for (const record of records) {
      const property = properties.get(normalizeRosterKey(record.residence));
      const roomKey = normalizeRosterKey(record.room);
      const propertyRooms = requestedRooms.get(property.id) || new Set();
      propertyRooms.add(roomKey);
      requestedRooms.set(property.id, propertyRooms);
    }

    let roomsCreated = 0;
    for (const [propertyId, roomKeys] of requestedRooms) {
      const property = [...properties.values()].find(item => item.id === propertyId);
      const propertyRooms = roomMaps.get(propertyId) || new Map();
      const missingRoomKeys = [...roomKeys].filter(roomKey => !propertyRooms.has(roomKey));
      if ((roomCounts.get(propertyId) || 0) + missingRoomKeys.length > property.room_count) {
        throw httpError(400, `${property.name} has fewer rooms than the spreadsheet allocations`);
      }
      for (const roomKey of missingRoomKeys) {
        const record = records.find(item =>
          normalizeRosterKey(item.residence) === normalizeRosterKey(property.name) &&
          normalizeRosterKey(item.room) === roomKey
        );
        const { rows } = await client.query(
          'INSERT INTO rooms (property_id,room_number) VALUES ($1,$2) RETURNING id',
          [propertyId, record.room]
        );
        propertyRooms.set(roomKey, rows[0].id);
        roomsCreated++;
      }
      roomMaps.set(propertyId, propertyRooms);
      roomCounts.set(propertyId, (roomCounts.get(propertyId) || 0) + missingRoomKeys.length);
    }

    await client.query(
      'DELETE FROM student_roster WHERE room_id IN (SELECT id FROM rooms WHERE property_id=ANY($1::int[]))',
      [propertyIds]
    );
    for (const record of records) {
      const property = properties.get(normalizeRosterKey(record.residence));
      const roomId = roomMaps.get(property.id).get(normalizeRosterKey(record.room));
      await client.query(
        `INSERT INTO student_roster (student_number,name,email,room_id)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (student_number) DO UPDATE
         SET name=EXCLUDED.name,email=EXCLUDED.email,room_id=EXCLUDED.room_id,imported_at=now()`,
        [record.studentNumber, record.name, record.email, roomId]
      );
    }

    await client.query(
      `UPDATE users
       SET room_id=NULL,residence_id=NULL,roster_verified=FALSE
       WHERE role='student'
         AND room_id IN (
           SELECT id FROM rooms WHERE property_id=ANY($1::int[])
         )`,
      [propertyIds]
    );
    await client.query(
      `UPDATE users u
       SET room_id=sr.room_id,residence_id=r.property_id,roster_verified=TRUE
       FROM student_roster sr JOIN rooms r ON r.id=sr.room_id
       WHERE u.role='student'
         AND u.student_number=sr.student_number
         AND lower(u.email)=sr.email
         AND lower(regexp_replace(trim(u.name), '[[:space:]]+', ' ', 'g'))=
             lower(regexp_replace(trim(sr.name), '[[:space:]]+', ' ', 'g'))
         AND r.property_id=ANY($1::int[])`,
      [propertyIds]
    );
    await client.query('COMMIT');
    res.json({ success: true, data: { imported: records.length, roomsCreated } });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};

