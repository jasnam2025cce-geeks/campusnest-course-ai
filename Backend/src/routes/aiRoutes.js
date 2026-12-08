import { Router } from 'express';
import authenticate from '../middleware/authenticate.js';
import authorize from '../middleware/authorize.js';
import validate from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rateLimiters.js';
import {
  summarizeBodySchema,
  indexAttachmentParamsSchema,
  askBodySchema,
} from '../validators/aiValidator.js';
import {
  summarizeAssignment,
  indexAttachmentForRag,
  askWorkspaceRag,
} from '../controllers/aiController.js';

const router = Router();

router.use(authenticate, authorize('admin', 'member'), aiLimiter);

router.post('/summarize', validate({ body: summarizeBodySchema }), summarizeAssignment);
router.post(
  '/attachments/:id/index',
  validate({ params: indexAttachmentParamsSchema }),
  indexAttachmentForRag
);
router.post('/ask', validate({ body: askBodySchema }), askWorkspaceRag);

export default router;