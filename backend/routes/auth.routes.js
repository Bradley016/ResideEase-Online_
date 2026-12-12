import { Router } from 'express';
import { signUp, signIn, me } from '../controllers/auth.controller.js';
import { authorize } from '../middlewares/auth.js';

const r = Router();
r.post('/sign-up', signUp);
r.post('/sign-in', signIn);
r.get('/me', authorize, me);
export default r;
