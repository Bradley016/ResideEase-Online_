import { httpError } from '../middlewares/error.js';
export const positiveId = value => {
  if (!/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value)) || Number(value) > 2147483647) throw httpError(400, 'A valid residence or staff ID is required');
  return Number(value);
};
export async function validateResidence(db, value) {
  const id = positiveId(value);
  const {rows} = await db.query('SELECT id FROM properties WHERE id=$1', [id]);
  if (!rows.length) throw httpError(400, 'Select an existing residence');
  return id;
}
export async function validateAssignee(db, value, propertyId) {
  const id = positiveId(value);
  const {rows} = await db.query('SELECT id, role, maintenance_property_id FROM users WHERE id=$1 FOR SHARE', [id]);
  if (!rows.length || rows[0].role !== 'maintenance' || rows[0].maintenance_property_id !== propertyId) {
    throw httpError(400, 'Choose the maintenance person assigned to this residence');
  }
  return id;
}
