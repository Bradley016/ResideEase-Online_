import { query } from '../database/pool.js';
import { httpError } from '../middlewares/error.js';

// A staff member who moves residence must not receive details from their old one.
const scope = `n.user_id = $1 AND ($2::text <> 'maintenance' OR r.property_id = $3::int)`;
export const listNotifications = async (req, res, next) => {
  try {
    const params = [req.user.id, req.user.role, req.user.maintenance_property_id];
    const { rows } = await query(`SELECT n.* FROM notifications n JOIN tickets t ON t.id=n.ticket_id JOIN rooms r ON r.id=t.room_id WHERE ${scope} ORDER BY n.created_at DESC, n.id DESC LIMIT 50`, params);
    const { rows: counts } = await query(`SELECT count(*)::int AS unread FROM notifications n JOIN tickets t ON t.id=n.ticket_id JOIN rooms r ON r.id=t.room_id WHERE ${scope} AND n.read_at IS NULL`, params);
    res.json({ success: true, data: { items: rows, unread: counts[0].unread } });
  } catch (error) { next(error); }
};
export const readNotification = async (req, res, next) => {
  try {
    if (!/^\d+$/.test(req.params.id)) throw httpError(400, 'Invalid notification');
    const { rows } = await query('UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id=$1 AND user_id=$2 RETURNING id, read_at', [req.params.id, req.user.id]);
    if (!rows.length) throw httpError(404, 'Notification not found');
    res.json({success:true,data:rows[0]});
  } catch (error) { next(error); }
};
