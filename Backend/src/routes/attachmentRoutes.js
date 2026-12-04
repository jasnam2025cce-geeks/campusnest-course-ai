import { Router } from 'express';
import { z } from 'zod';
import authenticate from '../middleware/authenticate.js';
import authorize from '../middleware/authorize.js';
import validate from '../middleware/validate.js';
import { handleSingleFileUpload } from '../middleware/upload.js';
import {
  uploadAssignmentAttachment,
  listAssignmentAttachments,
} from '../controllers/attachmentController.js';

const router = Router();

const assignmentIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid assignment ID'),
});

router.use(authenticate, authorize('admin', 'member'));

router.get(
  '/:id/attachments',
  validate({ params: assignmentIdParamsSchema }),
  listAssignmentAttachments
);

router.post(
  '/:id/attachments',
  validate({ params: assignmentIdParamsSchema }),
  handleSingleFileUpload('file'),
  uploadAssignmentAttachment
);

export default router;