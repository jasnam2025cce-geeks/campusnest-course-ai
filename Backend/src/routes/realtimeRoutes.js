import { Router } from 'express';
import { z } from 'zod';
import authenticate from '../middleware/authenticate.js';
import authorize from '../middleware/authorize.js';
import validate from '../middleware/validate.js';
import {
  listWorkspaceMessages,
  createWorkspaceMessage,
  listWorkspaceActivities,
  listMyNotifications,
  markNotificationRead,
} from '../controllers/realtimeController.js';

const router = Router();

const notifIdSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid notification ID'),
});

const messageQuerySchema = z.object({
  room: z.string().trim().max(80).optional(),
  limit: z.string().optional(),
});

const createMessageSchema = z.object({
  room: z.string().trim().max(80).optional(),
  text: z.string().trim().min(1).max(2000),
});

router.use(authenticate, authorize('admin', 'member'));

router.get('/messages', validate({ query: messageQuerySchema }), listWorkspaceMessages);
router.post('/messages', validate({ body: createMessageSchema }), createWorkspaceMessage);
router.get('/activities', listWorkspaceActivities);
router.get('/notifications', listMyNotifications);
router.patch(
  '/notifications/:id/read',
  validate({ params: notifIdSchema }),
  markNotificationRead
);

export default router;