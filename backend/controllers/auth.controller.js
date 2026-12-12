import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool, query } from '../database/pool.js';
import { JWT_SECRET, JWT_EXPIRES_IN } from '../config/env.js';
import { httpError } from '../middlewares/error.js';

const sign = (userId) => jwt.sign({ userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

// Public sign-up always creates a student. Staff accounts are created by an admin.
export const signUp = async (req, res, next) => {
  const { name, email, password, studentNumber, propertyId, roomId } = req.body;
  const cleanName = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanStudentNumber = typeof studentNumber === 'string'
    ? studentNumber.trim().toLocaleUpperCase('en-US')
    : '';
  const property = Number(propertyId);
  const room = Number(roomId);
  if (
    !cleanName ||
    cleanName.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
    cleanEmail.length > 320 ||
    typeof password !== 'string' ||
    password.length < 8 ||
    !cleanStudentNumber ||
    cleanStudentNumber.length > 100 ||
    !Number.isSafeInteger(property) ||
    property < 1 ||
    property > 2147483647 ||
    !Number.isSafeInteger(room) ||
    room < 1 ||
    room > 2147483647
  ) {
    return next(httpError(400, 'Enter your name, email, student number, password, residence, and room'));
  }

  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    const hash = await bcrypt.hash(password, 10);
    await client.query('BEGIN');
    const { rows: rooms } = await client.query(
      'SELECT id FROM rooms WHERE id=$1 AND property_id=$2 FOR UPDATE',
      [room, property]
    );
    if (!rooms.length) {
      throw httpError(400, 'Choose a room in the selected residence');
    }

    const { rows: rosterEntries } = await client.query(
      `SELECT student_number FROM student_roster
       WHERE student_number=$1
         AND email=$2
         AND lower(regexp_replace(trim(name), '[[:space:]]+', ' ', 'g'))=
             lower(regexp_replace(trim($3), '[[:space:]]+', ' ', 'g'))
         AND room_id=$4
       FOR SHARE`,
      [cleanStudentNumber, cleanEmail, cleanName, room]
    );
    if (!rosterEntries.length) {
      throw httpError(403, 'Your details do not match the authorized student roster. Check your name, student number, email, residence, and room with the administrator.');
    }

    const { rows: occupied } = await client.query(
      "SELECT id FROM users WHERE room_id=$1 AND role='student' LIMIT 1",
      [room]
    );
    if (occupied.length) {
      throw httpError(409, 'This room has already been claimed. Check your residence and room allocation with the administrator.');
    }

    const { rows } = await client.query(
      `INSERT INTO users (name, email, student_number, password_hash, role, room_id)
       VALUES ($1, $2, $3, $4, 'student', $5)
       RETURNING id, name, email, student_number, role, room_id`,
      [cleanName, cleanEmail, cleanStudentNumber, hash, room]
    );
    await client.query('COMMIT');
    res.status(201).json({ success: true, data: { token: sign(rows[0].id), user: rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};

export const signIn = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { rows } = await query('SELECT * FROM users WHERE email = lower($1)', [email ?? '']);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password ?? '', user.password_hash))) {
      throw httpError(401, 'Invalid email or password');
    }
    const { password_hash, ...safe } = user;
    res.json({ success: true, data: { token: sign(user.id), user: safe } });
  } catch (err) { next(err); }
};

export const updateAdminProfile = async (req, res, next) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim().replace(/\s+/g, ' ') : '';
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const { currentPassword, newPassword } = req.body;

  if (!name || name.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) {
    return next(httpError(400, 'Enter a valid name and email address'));
  }
  if (typeof currentPassword !== 'string' || !currentPassword) {
    return next(httpError(400, 'Enter your current password to update your profile'));
  }
  if (newPassword !== undefined && (typeof newPassword !== 'string' || newPassword.length < 8)) {
    return next(httpError(400, 'The new password must be at least 8 characters'));
  }

  const client = await pool.connect().catch(next);
  if (!client) return;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT id,password_hash FROM users WHERE id=$1 AND role=$2 FOR UPDATE',
      [req.user.id, 'admin']
    );
    if (!rows.length) throw httpError(403, 'Only an administrator can edit this profile');
    if (!(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
      throw httpError(400, 'Current password is incorrect');
    }

    const passwordHash = newPassword === undefined
      ? rows[0].password_hash
      : await bcrypt.hash(newPassword, 10);
    const { rows: updated } = await client.query(
      `UPDATE users SET name=$1,email=$2,password_hash=$3
       WHERE id=$4
       RETURNING id,name,email,role,room_id,maintenance_property_id`,
      [name, email, passwordHash, req.user.id]
    );
    await client.query('COMMIT');
    res.json({ success: true, data: updated[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};

export const me = (req, res) => res.json({ success: true, data: req.user });
