import { Router } from 'express';
import { signUp, signIn, me, updateAdminProfile } from '../controllers/auth.controller.js';
import { authorize, requireRole } from '../middlewares/auth.js';

const r = Router();
r.post('/sign-up', signUp);
r.post('/sign-in', signIn);
r.get('/me', authorize, me);
r.patch('/profile', authorize, requireRole('admin'), updateAdminProfile);
export default r;
