import Assignment from '../models/Assignment.js';
import Activity from '../models/Activity.js';
import AppError from '../utils/AppError.js';
import { emitToWorkspace } from '../sockets/socketGateway.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function canModifyAssignment(assignment, user) {
  if (user.role === 'admin') {
    return true;
  }
  return assignment.createdBy?.toString() === user._id.toString();
}

export async function listAssignments(req, res, next) {
  try {
    const workspaceId = req.user.workspaceId;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const filter = { workspaceId };
    if (req.query.status) {
      filter.status = req.query.status;
    }
    if (req.query.priority) {
      filter.priority = req.query.priority;
    }

    const andConditions = [];
    if (req.query.mine === 'true') {
      andConditions.push({
        $or: [{ createdBy: req.user._id }, { assigneeId: req.user._id }],
      });
    }
    if (req.query.search) {
      const escaped = req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      andConditions.push({
        $or: [
          { title: { $regex: escaped, $options: 'i' } },
          { description: { $regex: escaped, $options: 'i' } },
        ],
      });
    }
    if (andConditions.length === 1) {
      Object.assign(filter, andConditions[0]);
    } else if (andConditions.length > 1) {
      filter.$and = andConditions;
    }

    const [items, total] = await Promise.all([
      Assignment.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('createdBy', 'name email role')
        .populate('assigneeId', 'name email role'),
      Assignment.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: items,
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

export async function getAssignmentStats(req, res, next) {
  try {
    const workspaceId = req.user.workspaceId;
    const now = new Date();

    const [byStatus, byPriority, overdueCount, totalCount] = await Promise.all([
      Assignment.aggregate([
        { $match: { workspaceId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Assignment.aggregate([
        { $match: { workspaceId } },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),
      Assignment.countDocuments({
        workspaceId,
        status: { $ne: 'done' },
        dueDate: { $lt: now },
      }),
      Assignment.countDocuments({ workspaceId }),
    ]);

    const statusCounts = { todo: 0, in_progress: 0, done: 0 };
    for (const row of byStatus) {
      if (row._id in statusCounts) {
        statusCounts[row._id] = row.count;
      }
    }

    const priorityCounts = { low: 0, medium: 0, high: 0 };
    for (const row of byPriority) {
      if (row._id in priorityCounts) {
        priorityCounts[row._id] = row.count;
      }
    }

    res.status(200).json({
      success: true,
      data: {
        total: totalCount,
        overdue: overdueCount,
        byStatus: statusCounts,
        byPriority: priorityCounts,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function createAssignment(req, res, next) {
  try {
    const normalizedTitle = req.body.title.trim();

    const existingDuplicate = await Assignment.findOne({
      workspaceId: req.user.workspaceId,
      title: { $regex: `^${escapeRegex(normalizedTitle)}$`, $options: 'i' },
    }).select('_id');

    if (existingDuplicate) {
      return next(
        new AppError(
          'An assignment with this title already exists in your workspace.',
          409,
          'DUPLICATE_ASSIGNMENT'
        )
      );
    }

    const assignment = await Assignment.create({
      workspaceId: req.user.workspaceId,
      title: normalizedTitle,
      description: req.body.description,
      status: req.body.status || 'todo',
      priority: req.body.priority || 'medium',
      dueDate: req.body.dueDate ? new Date(req.body.dueDate) : null,
      assigneeId: req.body.assigneeId || null,
      createdBy: req.user._id,
    });

    await assignment.populate('createdBy', 'name email role');
    await assignment.populate('assigneeId', 'name email role');

    await Activity.create({
      workspaceId: req.user.workspaceId,
      actorId: req.user._id,
      action: 'assignment_created',
      entityType: 'assignment',
      entityId: assignment._id,
      meta: { title: assignment.title },
    });

    emitToWorkspace(req.user.workspaceId, 'assignment:created', {
      assignment,
      actorId: req.user._id,
    });

    res.status(201).json({
      success: true,
      data: assignment,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAssignmentById(req, res, next) {
  try {
    const assignment = await Assignment.findOne({
      _id: req.params.id,
      workspaceId: req.user.workspaceId,
    })
      .populate('createdBy', 'name email role')
      .populate('assigneeId', 'name email role');

    if (!assignment) {
      return next(new AppError('Assignment not found', 404, 'NOT_FOUND'));
    }

    res.status(200).json({
      success: true,
      data: assignment,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateAssignment(req, res, next) {
  try {
    const assignment = await Assignment.findOne({
      _id: req.params.id,
      workspaceId: req.user.workspaceId,
    });

    if (!assignment) {
      return next(new AppError('Assignment not found', 404, 'NOT_FOUND'));
    }

    if (!canModifyAssignment(assignment, req.user)) {
      return next(
        new AppError('You do not have permission to edit this assignment', 403, 'FORBIDDEN')
      );
    }

    if ('title' in req.body && typeof req.body.title === 'string') {
      const normalizedTitle = req.body.title.trim();
      const duplicateOther = await Assignment.findOne({
        _id: { $ne: assignment._id },
        workspaceId: req.user.workspaceId,
        title: { $regex: `^${escapeRegex(normalizedTitle)}$`, $options: 'i' },
      }).select('_id');

      if (duplicateOther) {
        return next(
          new AppError(
            'Another assignment with this title already exists in your workspace.',
            409,
            'DUPLICATE_ASSIGNMENT'
          )
        );
      }
    }

    const allowedFields = ['title', 'description', 'status', 'priority', 'dueDate', 'assigneeId'];
    for (const field of allowedFields) {
      if (field in req.body) {
        if (field === 'dueDate') {
          assignment.dueDate = req.body.dueDate ? new Date(req.body.dueDate) : null;
        } else {
          assignment[field] = req.body[field];
        }
      }
    }

    await assignment.save();
    await assignment.populate('createdBy', 'name email role');
    await assignment.populate('assigneeId', 'name email role');

    await Activity.create({
      workspaceId: req.user.workspaceId,
      actorId: req.user._id,
      action: 'assignment_updated',
      entityType: 'assignment',
      entityId: assignment._id,
      meta: { title: assignment.title, status: assignment.status },
    });

    emitToWorkspace(req.user.workspaceId, 'assignment:updated', {
      assignment,
      actorId: req.user._id,
    });

    res.status(200).json({
      success: true,
      data: assignment,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteAssignment(req, res, next) {
  try {
    const assignment = await Assignment.findOne({
      _id: req.params.id,
      workspaceId: req.user.workspaceId,
    });

    if (!assignment) {
      return next(new AppError('Assignment not found', 404, 'NOT_FOUND'));
    }

    if (!canModifyAssignment(assignment, req.user)) {
      return next(
        new AppError('You do not have permission to delete this assignment', 403, 'FORBIDDEN')
      );
    }

    await assignment.deleteOne();

    await Activity.create({
      workspaceId: req.user.workspaceId,
      actorId: req.user._id,
      action: 'assignment_deleted',
      entityType: 'assignment',
      entityId: assignment._id,
      meta: { title: assignment.title },
    });

    emitToWorkspace(req.user.workspaceId, 'assignment:deleted', {
      assignmentId: assignment._id,
      actorId: req.user._id,
    });

    res.status(200).json({
      success: true,
      message: 'Assignment deleted',
    });
  } catch (err) {
    next(err);
  }
}
