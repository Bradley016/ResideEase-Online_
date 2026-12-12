import { Router } from 'express';
import express from 'express';
import {
  createProperty, createRoom, createStaff, listRooms, listStaff, listStudents,
  listProperties, assignStaffResidence, deleteUser, importStudentRoster,
} from '../controllers/admin.controller.js';
import { authorize, requireRole } from '../middlewares/auth.js';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const r = Router();
r.get('/rooms', listRooms); // public, for the sign-up room picker
r.use(authorize);
r.get('/staff', requireRole('maintenance', 'admin'), listStaff);
r.get('/students', requireRole('admin'), listStudents);
r.post(
  '/students/roster',
  requireRole('admin'),
  express.raw({ type: ['text/csv', XLSX_TYPE], limit: '5mb' }),
  importStudentRoster
);
r.get('/properties', requireRole('admin'), listProperties);
r.delete('/users/:id', requireRole('admin'), deleteUser);
r.patch('/staff/:id/residence', requireRole('admin'), assignStaffResidence);
r.post('/properties', requireRole('admin'), createProperty);
r.post('/rooms', requireRole('admin'), createRoom);
r.post('/staff', requireRole('admin'), createStaff);
export default r;
