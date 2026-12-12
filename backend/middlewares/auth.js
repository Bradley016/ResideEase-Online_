import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../config/env.js';
import { query } from '../database/pool.js';

export const authorize = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.split(' ')[1] : req.cookies?.token;
    if (!token) return res.status(401).json({ success: false, message: 'Unauthorized' });

    const { userId } = jwt.verify(token, JWT_SECRET);
    const { rows } = await query(
      'SELECT u.id,u.name,u.email,u.role,u.room_id,u.residence_id,u.roster_verified,u.login_number,u.maintenance_property_id,p.name AS maintenance_property_name,rp.name AS residence_name FROM users u LEFT JOIN properties p ON p.id=u.maintenance_property_id LEFT JOIN properties rp ON rp.id=u.residence_id WHERE u.id=$1',
      [userId]
    );
    if (!rows[0]) return res.status(401).json({ success: false, message: 'Unauthorized' });

    req.user = rows[0];
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Unauthorized' });
  }
};

export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ success: false, message: 'Forbidden' });
  }
  next();
};
