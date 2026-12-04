import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      default: null,
      index: true,
    },
    event: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      index: true,
    },
    outcome: {
      type: String,
      required: true,
      enum: ['success', 'failure'],
    },
    ip: {
      type: String,
      default: '',
      maxlength: 100,
    },
    userAgent: {
      type: String,
      default: '',
      maxlength: 300,
    },
    meta: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ workspaceId: 1, createdAt: -1 });

function blockMutation(next) {
  next(new Error('AuditLog entries are append-only and cannot be modified or deleted'));
}

auditLogSchema.pre('updateOne', blockMutation);
auditLogSchema.pre('updateMany', blockMutation);
auditLogSchema.pre('findOneAndUpdate', blockMutation);
auditLogSchema.pre('deleteOne', blockMutation);
auditLogSchema.pre('deleteMany', blockMutation);
auditLogSchema.pre('findOneAndDelete', blockMutation);

export default mongoose.model('AuditLog', auditLogSchema);