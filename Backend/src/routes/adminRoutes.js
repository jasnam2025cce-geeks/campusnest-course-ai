import { Router } from 'express';
import { z } from 'zod';
import authenticate from '../middleware/authenticate.js';
import authorize from '../middleware/authorize.js';
import validate from '../middleware/validate.js';
import {
  listWorkspaceMembers,
  updateWorkspaceMember,
  listWorkspaceAuditLogs,
} from '../controllers/adminController.js';

const router = Router();

const memberIdSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid member ID'),
});

const updateMemberSchema = z
  .object({
    role: z.enum(['admin', 'member']).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => data.role !== undefined || data.isActive !== undefined, {
    message: 'Provide at least one field to update (role or isActive)',
  });

const auditQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  event: z.string().trim().max(100).optional(),
});

router.use(authenticate, authorize('admin'));

router.get('/members', listWorkspaceMembers);
router.patch(
  '/members/:id',
  validate({ params: memberIdSchema, body: updateMemberSchema }),
  updateWorkspaceMember
);
router.get('/audit-logs', validate({ query: auditQuerySchema }), listWorkspaceAuditLogs);

export default router;