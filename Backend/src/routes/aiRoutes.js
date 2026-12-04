import { Router } from 'express';
import { z } from 'zod';
import authenticate from '../middleware/authenticate.js';
import authorize from '../middleware/authorize.js';
import validate from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rateLimiters.js';
import {
  summarizeAssignment,
  indexAttachmentForRag,
  askWorkspaceRag,
} from '../controllers/aiController.js';

const router = Router();

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID');

const summarizeBodySchema = z.object({
  assignmentId: objectIdSchema,
  forceRefresh: z.boolean().optional(),
});

const askBodySchema = z.object({
  question: z.string().trim().min(2).max(1000),
  assignmentId: objectIdSchema.optional(),
});

router.use(authenticate, authorize('admin', 'member'), aiLimiter);

router.post('/summarize', validate({ body: summarizeBodySchema }), summarizeAssignment);
router.post(
  '/attachments/:id/index',
  validate({ params: z.object({ id: objectIdSchema }) }),
  indexAttachmentForRag
);
router.post('/ask', validate({ body: askBodySchema }), askWorkspaceRag);

export default router;