import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../database/pool.js';
import { JWT_SECRET, JWT_EXPIRES_IN } from '../config/env.js';
import { httpError } from '../middlewares/error.js';

const sign = (userId) => jwt.sign({ userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

// Public sign-up always creates a student. Staff accounts are created by an admin.
export const signUp = async (req, res, next) => {
  try {
    const { name, email, password, roomId } = req.body;
    if (!name || !email || !password || password.length < 8) {
      throw httpError(400, 'Name, email and a password of at least 8 characters are required');
    }
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await query(
      `INSERT INTO users (name, email, password_hash, role, room_id)
       VALUES ($1, lower($2), $3, 'student', $4)
       RETURNING id, name, email, role, room_id`,
      [name, email, hash, roomId ?? null]
    );
    res.status(201).json({ success: true, data: { token: sign(rows[0].id), user: rows[0] } });
  } catch (err) { next(err); }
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

export const me = (req, res) => res.json({ success: true, data: req.user });
