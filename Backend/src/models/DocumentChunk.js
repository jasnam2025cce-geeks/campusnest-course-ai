import mongoose from 'mongoose';

const documentChunkSchema = new mongoose.Schema(
  {
    attachmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Attachment',
      required: true,
      index: true,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    text: {
      type: String,
      required: true,
    },
    tokenCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    vectorId: {
      type: String,
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);

documentChunkSchema.index({ workspaceId: 1, attachmentId: 1, chunkIndex: 1 }, { unique: true });

export default mongoose.model('DocumentChunk', documentChunkSchema);