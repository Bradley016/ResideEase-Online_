import { Router } from 'express';
import { authorize } from '../middlewares/auth.js';
import { listNotifications, readNotification } from '../controllers/notification.controller.js';
const router = Router();
router.use(authorize);
router.get('/', listNotifications);
router.patch('/:id/read', readNotification);
export default router;
