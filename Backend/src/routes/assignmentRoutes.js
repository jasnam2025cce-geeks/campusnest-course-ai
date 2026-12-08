import { Router } from 'express';
import { z } from 'zod';
import authenticate from '../middleware/authenticate.js';
import authorize from '../middleware/authorize.js';
import validate from '../middleware/validate.js';
import {
  listAssignments,
  getAssignmentStats,
  createAssignment,
  getAssignmentById,
  updateAssignment,
  deleteAssignment,
} from '../controllers/assignmentController.js';

const router = Router();

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

const listQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  status: z.enum(['todo', 'in_progress', 'done']).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  mine: z.enum(['true', 'false']).optional(),
  search: z.string().trim().max(120).optional(),
});

const createBodySchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(2).max(5000),
  status: z.enum(['todo', 'in_progress', 'done']).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  assigneeId: objectIdSchema.nullable().optional(),
});

const updateBodySchema = createBodySchema.partial();

router.use(authenticate, authorize('admin', 'member'));

router.get('/stats', getAssignmentStats);
router.get('/', validate({ query: listQuerySchema }), listAssignments);
router.post('/', validate({ body: createBodySchema }), createAssignment);
router.get('/:id', validate({ params: z.object({ id: objectIdSchema }) }), getAssignmentById);
router.patch(
  '/:id',
  validate({ params: z.object({ id: objectIdSchema }), body: updateBodySchema }),
  updateAssignment
);
router.delete('/:id', validate({ params: z.object({ id: objectIdSchema }) }), deleteAssignment);

export default router;