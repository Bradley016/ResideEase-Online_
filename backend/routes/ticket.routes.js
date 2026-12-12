import { Router } from 'express';
import {
  createTicket, listTickets, getTicket, updateTicket, addComment,
} from '../controllers/ticket.controller.js';
import { authorize, requireRole } from '../middlewares/auth.js';

const r = Router();
r.use(authorize);
r.post('/', createTicket);
r.get('/', listTickets);
r.get('/:id', getTicket);
r.patch('/:id', requireRole('maintenance', 'admin'), updateTicket);
r.post('/:id/comments', addComment);
export default r;
