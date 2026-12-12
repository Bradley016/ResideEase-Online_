import { Router } from 'express';
import {
  createProperty, createRoom, createStaff, listRooms, listStaff, listProperties, assignStaffResidence,
} from '../controllers/admin.controller.js';
import { authorize, requireRole } from '../middlewares/auth.js';

const r = Router();
r.get('/rooms', listRooms); // public, for the sign-up room picker
r.use(authorize);
r.get('/staff', requireRole('maintenance', 'admin'), listStaff);
r.get('/properties', requireRole('admin'), listProperties);
r.patch('/staff/:id/residence', requireRole('admin'), assignStaffResidence);
r.post('/properties', requireRole('admin'), createProperty);
r.post('/rooms', requireRole('admin'), createRoom);
r.post('/staff', requireRole('admin'), createStaff);
export default r;
