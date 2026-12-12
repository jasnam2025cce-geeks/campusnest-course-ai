import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import Assignment from '../models/Assignment.js';
import Attachment from '../models/Attachment.js';
import DocumentChunk from '../models/DocumentChunk.js';
import Activity from '../models/Activity.js';
import AppError from '../utils/AppError.js';
import { emitToWorkspace } from '../sockets/socketGateway.js';

function hasCloudinaryConfig() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function toSafeInlineFilename(name = 'attachment') {
  return String(name).replace(/["\r\n/\\]/g, '_');
}

async function uploadBufferToCloudinary(file, workspaceId) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `campusnest/${workspaceId}`;

  const signatureBase = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(signatureBase).digest('hex');

  const formData = new FormData();
  const blob = new Blob([file.buffer], { type: file.mimetype });
  formData.append('file', blob, file.originalname);
  formData.append('api_key', apiKey);
  formData.append('timestamp', String(timestamp));
  formData.append('signature', signature);
  formData.append('folder', folder);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`,
    {
      method: 'POST',
      body: formData,
    }
  );

  if (!response.ok) {
    throw new AppError('Failed to upload file to cloud storage', 502, 'STORAGE_UPLOAD_FAILED');
  }

  const data = await response.json();
  const secureUrl = data.secure_url || data.url;
  if (!secureUrl || !/^https:\/\//i.test(secureUrl)) {
    throw new AppError('Storage did not return a valid HTTPS URL', 502, 'INSECURE_FILE_URL');
  }

  return {
    fileUrl: secureUrl,
    publicId: data.public_id,
  };
}

async function saveLocalDevAttachment(file, workspaceId) {
  if (process.env.NODE_ENV === 'production') {
    throw new AppError('Cloud storage is not configured', 500, 'STORAGE_NOT_CONFIGURED');
  }

  const uploadDir = path.resolve(process.cwd(), 'uploads', String(workspaceId));
  await fs.mkdir(uploadDir, { recursive: true });

  const ext = path.extname(file.originalname) || '';
  const publicId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  const fullPath = path.join(uploadDir, publicId);

  await fs.writeFile(fullPath, file.buffer);

  return {
    fileUrl: `https://local.campusnest.dev/uploads/${workspaceId}/${publicId}`,
    publicId: `local/${workspaceId}/${publicId}`,
  };
}

export async function uploadAssignmentAttachment(req, res, next) {
  try {
    if (!req.file) {
      return next(new AppError('Please attach a file under field name "file"', 400, 'NO_FILE'));
    }

    const assignment = await Assignment.findOne({
      _id: req.params.id,
      workspaceId: req.user.workspaceId,
    });

    if (!assignment) {
      return next(new AppError('Assignment not found in your workspace', 404, 'NOT_FOUND'));
    }

    const fileHash = crypto
      .createHash('sha256')
      .update(req.file.buffer)
      .digest('hex');

    const existingAttachment = await Attachment.findOne({
      assignmentId: assignment._id,
      workspaceId: req.user.workspaceId,
      $or: [
        { fileHash },
        {
          originalName: req.file.originalname,
          sizeBytes: req.file.size,
        },
      ],
    }).populate('uploadedBy', 'name email role');

    if (existingAttachment) {
      if (!existingAttachment.fileHash) {
        existingAttachment.fileHash = fileHash;
        await existingAttachment.save();
      }
      return res.status(200).json({
        success: true,
        duplicate: true,
        message: `${existingAttachment.originalName} is already attached to this assignment.`,
        data: existingAttachment,
      });
    }

    const stored = hasCloudinaryConfig()
      ? await uploadBufferToCloudinary(req.file, req.user.workspaceId)
      : await saveLocalDevAttachment(req.file, req.user.workspaceId);

    const attachment = await Attachment.create({
      assignmentId: assignment._id,
      workspaceId: req.user.workspaceId,
      uploadedBy: req.user._id,
      originalName: req.file.originalname,
      fileHash,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      fileUrl: stored.fileUrl,
      publicId: stored.publicId,
    });

    await attachment.populate('uploadedBy', 'name email role');

    await Activity.create({
      workspaceId: req.user.workspaceId,
      actorId: req.user._id,
      action: 'attachment_uploaded',
      entityType: 'attachment',
      entityId: attachment._id,
      meta: {
        assignmentId: assignment._id,
        originalName: attachment.originalName,
        sizeBytes: attachment.sizeBytes,
      },
    });

    emitToWorkspace(req.user.workspaceId, 'attachment:created', {
      attachment,
      assignmentId: assignment._id,
      actorId: req.user._id,
    });

    res.status(201).json({
      success: true,
      duplicate: false,
      data: attachment,
    });
  } catch (err) {
    next(err);
  }
}

export async function listAssignmentAttachments(req, res, next) {
  try {
    const assignment = await Assignment.findOne({
      _id: req.params.id,
      workspaceId: req.user.workspaceId,
    });

    if (!assignment) {
      return next(new AppError('Assignment not found in your workspace', 404, 'NOT_FOUND'));
    }

    const attachments = await Attachment.find({
      assignmentId: assignment._id,
      workspaceId: req.user.workspaceId,
    })
      .sort({ createdAt: -1 })
      .populate('uploadedBy', 'name email role');

    res.status(200).json({
      success: true,
      data: attachments,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAssignmentAttachmentContent(req, res, next) {
  try {
    const assignment = await Assignment.findOne({
      _id: req.params.id,
      workspaceId: req.user.workspaceId,
    });

    if (!assignment) {
      return next(new AppError('Assignment not found in your workspace', 404, 'NOT_FOUND'));
    }

    const attachment = await Attachment.findOne({
      _id: req.params.attachmentId,
      assignmentId: assignment._id,
      workspaceId: req.user.workspaceId,
    });

    if (!attachment) {
      return next(new AppError('Attachment not found in your workspace', 404, 'NOT_FOUND'));
    }

    const safeFilename = toSafeInlineFilename(attachment.originalName);
    res.setHeader('Content-Type', attachment.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${safeFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const localMatch = attachment.publicId?.match(/^local\/([^/]+)\/(.+)$/);
    if (localMatch) {
      const workspaceUploadDir = path.resolve(
        process.cwd(),
        'uploads',
        String(req.user.workspaceId)
      );
      const safeFileName = path.basename(localMatch[2]);
      const fullPath = path.resolve(workspaceUploadDir, safeFileName);

      if (!fullPath.startsWith(`${workspaceUploadDir}${path.sep}`)) {
        return next(new AppError('Invalid attachment file path', 400, 'INVALID_FILE_PATH'));
      }

      await fs.access(fullPath);
      const stream = createReadStream(fullPath);
      stream.on('error', (err) => next(err));
      return stream.pipe(res);
    }

    if (!/^https:\/\//i.test(attachment.fileUrl || '')) {
      return next(new AppError('Attachment URL is unavailable', 404, 'FILE_UNAVAILABLE'));
    }

    const remoteRes = await fetch(attachment.fileUrl);
    if (!remoteRes.ok || !remoteRes.body) {
      return next(
        new AppError('Unable to retrieve attachment content', 502, 'FETCH_FAILED')
      );
    }

    const buffer = Buffer.from(await remoteRes.arrayBuffer());
    return res.status(200).send(buffer);
  } catch (err) {
    if (err.code === 'ENOENT') {
      return next(new AppError('Attachment file not found on disk', 404, 'FILE_NOT_FOUND'));
    }
    next(err);
  }
}

export async function deleteAssignmentAttachment(req, res, next) {
  try {
    const assignment = await Assignment.findOne({
      _id: req.params.id,
      workspaceId: req.user.workspaceId,
    });

    if (!assignment) {
      return next(new AppError('Assignment not found in your workspace', 404, 'NOT_FOUND'));
    }

    const attachment = await Attachment.findOne({
      _id: req.params.attachmentId,
      assignmentId: assignment._id,
      workspaceId: req.user.workspaceId,
    });

    if (!attachment) {
      return next(new AppError('Attachment not found in your workspace', 404, 'NOT_FOUND'));
    }

    const canDelete =
      req.user.role === 'admin' ||
      attachment.uploadedBy?.toString() === req.user._id.toString() ||
      assignment.createdBy?.toString() === req.user._id.toString();

    if (!canDelete) {
      return next(
        new AppError('You do not have permission to delete this attachment', 403, 'FORBIDDEN')
      );
    }

    await DocumentChunk.deleteMany({
      attachmentId: attachment._id,
      workspaceId: req.user.workspaceId,
    });

    const localMatch = attachment.publicId?.match(/^local\/([^/]+)\/(.+)$/);
    if (localMatch) {
      const workspaceUploadDir = path.resolve(
        process.cwd(),
        'uploads',
        String(req.user.workspaceId)
      );
      const safeFileName = path.basename(localMatch[2]);
      const fullPath = path.resolve(workspaceUploadDir, safeFileName);
      if (fullPath.startsWith(`${workspaceUploadDir}${path.sep}`)) {
        await fs.unlink(fullPath).catch((err) => {
          if (err.code !== 'ENOENT') {
            console.error('Failed to remove local attachment file:', err.message);
          }
        });
      }
    }

    await attachment.deleteOne();

    await Activity.create({
      workspaceId: req.user.workspaceId,
      actorId: req.user._id,
      action: 'attachment_deleted',
      entityType: 'attachment',
      entityId: attachment._id,
      meta: {
        assignmentId: assignment._id,
        originalName: attachment.originalName,
      },
    });

    emitToWorkspace(req.user.workspaceId, 'attachment:deleted', {
      attachmentId: attachment._id,
      assignmentId: assignment._id,
      actorId: req.user._id,
    });

    res.status(200).json({
      success: true,
      message: 'Attachment deleted',
      data: {
        attachmentId: attachment._id,
      },
    });
  } catch (err) {
    next(err);
  }
}