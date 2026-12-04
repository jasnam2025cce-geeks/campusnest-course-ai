import User from '../models/User.js';
import AuditLog from '../models/AuditLog.js';
import AppError from '../utils/AppError.js';
import { recordAuditLog } from '../services/auditService.js';

export async function listWorkspaceMembers(req, res, next) {
  try {
    const members = await User.find({ workspaceId: req.user.workspaceId })
      .select('name email role isActive lastLoginAt createdAt')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: members,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateWorkspaceMember(req, res, next) {
  try {
    const targetUser = await User.findOne({
      _id: req.params.id,
      workspaceId: req.user.workspaceId,
    });

    if (!targetUser) {
      return next(new AppError('Member not found in your workspace', 404, 'NOT_FOUND'));
    }

    if (
      targetUser._id.toString() === req.user._id.toString() &&
      req.body.isActive === false
    ) {
      return next(
        new AppError('You cannot deactivate your own account', 400, 'SELF_DEACTIVATE')
      );
    }

    const previousRole = targetUser.role;
    const previousActive = targetUser.isActive;

    if (typeof req.body.role === 'string') {
      targetUser.role = req.body.role;
    }
    if (typeof req.body.isActive === 'boolean') {
      targetUser.isActive = req.body.isActive;
    }

    await targetUser.save();

    if (previousRole !== targetUser.role) {
      await recordAuditLog({
        req,
        userId: req.user._id,
        workspaceId: req.user.workspaceId,
        event: 'role_change',
        outcome: 'success',
        meta: {
          targetUserId: targetUser._id,
          targetEmail: targetUser.email,
          from: previousRole,
          to: targetUser.role,
        },
      });
    }

    if (previousActive !== targetUser.isActive) {
      await recordAuditLog({
        req,
        userId: req.user._id,
        workspaceId: req.user.workspaceId,
        event: 'member_status_change',
        outcome: 'success',
        meta: {
          targetUserId: targetUser._id,
          targetEmail: targetUser.email,
          isActive: targetUser.isActive,
        },
      });
    }

    res.status(200).json({
      success: true,
      data: {
        id: targetUser._id,
        name: targetUser.name,
        email: targetUser.email,
        role: targetUser.role,
        isActive: targetUser.isActive,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listWorkspaceAuditLogs(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter = { workspaceId: req.user.workspaceId };
    if (req.query.event) {
      filter.event = req.query.event;
    }

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('userId', 'name email role'),
      AuditLog.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
}