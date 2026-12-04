import mongoose from 'mongoose';

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    status: {
      type: String,
      enum: ['active', 'archived'],
      default: 'active',
    },
    settings: {
      allowMemberFileUploads: {
        type: Boolean,
        default: true,
      },
      maxFileSizeBytes: {
        type: Number,
        default: 5242880,
      },
    },
  },
  { timestamps: true }
);

export default mongoose.model('Workspace', workspaceSchema);