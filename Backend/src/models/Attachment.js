import mongoose from 'mongoose';

const attachmentSchema = new mongoose.Schema(
  {
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Assignment',
      required: true,
      index: true,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    fileHash: {
      type: String,
      trim: true,
      index: true,
      default: null,
    },
    mimeType: {
      type: String,
      required: true,
      enum: ['image/png', 'image/jpeg', 'application/pdf', 'text/plain'],
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
      max: 5242880,
    },
    fileUrl: {
      type: String,
      required: true,
      validate: {
        validator: (val) => /^https:\/\//i.test(val),
        message: 'fileUrl must use HTTPS',
      },
    },
    publicId: {
      type: String,
      required: true,
      trim: true,
    },
    indexedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

attachmentSchema.index({ workspaceId: 1, assignmentId: 1 });
attachmentSchema.index({ workspaceId: 1, assignmentId: 1, fileHash: 1 });

export default mongoose.model('Attachment', attachmentSchema);