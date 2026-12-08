import { z } from 'zod';

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ObjectId');

export const summarizeBodySchema = z.object({
  assignmentId: objectIdSchema,
  forceRefresh: z.boolean().optional(),
});

export const indexAttachmentParamsSchema = z.object({
  id: objectIdSchema,
});

export const askBodySchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Question must be at least 2 characters')
    .max(1000, 'Question must be at most 1000 characters'),
  assignmentId: objectIdSchema.optional(),
});