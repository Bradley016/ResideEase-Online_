import { Router } from 'express';
import { signUp, signIn, me, updateAdminProfile, registrationOptions } from '../controllers/auth.controller.js';
import { authorize, requireRole } from '../middlewares/auth.js';

const r = Router();
r.post('/sign-up', signUp);
r.post('/sign-in', signIn);
r.get('/registration-options', registrationOptions);
r.get('/me', authorize, me);
r.patch('/profile', authorize, requireRole('admin'), updateAdminProfile);
export default r;
