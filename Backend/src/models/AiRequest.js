import mongoose from 'mongoose';

const aiRequestSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: ['summary', 'rag_query'],
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Assignment',
      default: null,
    },
    attachmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Attachment',
      default: null,
    },
    promptText: {
      type: String,
      required: true,
      maxlength: 4000,
    },
    responseText: {
      type: String,
      required: true,
    },
    model: {
      type: String,
      required: true,
      trim: true,
    },
    tokensUsed: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

aiRequestSchema.index({ workspaceId: 1, createdAt: -1 });

export default mongoose.model('AiRequest', aiRequestSchema);