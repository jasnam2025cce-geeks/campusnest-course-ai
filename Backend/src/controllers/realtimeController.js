import Message from '../models/Message.js';
import Activity from '../models/Activity.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { sanitizeText } from '../utils/sanitizeOutput.js';

export async function listWorkspaceMessages(req, res, next) {
  try {
    const room = req.query.room || 'general';
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 30));

    const messages = await Message.find({
      workspaceId: req.user.workspaceId,
      room,
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('senderId', 'name email role');

    res.status(200).json({
      success: true,
      data: messages.reverse(),
    });
  } catch (err) {
    next(err);
  }
}

export async function createWorkspaceMessage(req, res, next) {
  try {
    const cleanText = sanitizeText(req.body.text);
    if (!cleanText) {
      return next(new AppError('Message text cannot be empty', 400, 'EMPTY_MESSAGE'));
    }

    const room = req.body.room || 'general';
    const message = await Message.create({
      workspaceId: req.user.workspaceId,
      senderId: req.user._id,
      room,
      text: cleanText,
    });

    await message.populate('senderId', 'name email role');

    const io = req.app.get('io');
    if (io) {
      io.to(`workspace:${req.user.workspaceId}`).emit('chat:message', message);
    }

    res.status(201).json({
      success: true,
      data: message,
    });
  } catch (err) {
    next(err);
  }
}

export async function listWorkspaceActivities(req, res, next) {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 25));

    const activities = await Activity.find({
      workspaceId: req.user.workspaceId,
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('actorId', 'name email role');

    res.status(200).json({
      success: true,
      data: activities,
    });
  } catch (err) {
    next(err);
  }
}

export async function listMyNotifications(req, res, next) {
  try {
    const notifications = await Notification.find({
      recipientId: req.user._id,
    })
      .sort({ createdAt: -1 })
      .limit(30);

    res.status(200).json({
      success: true,
      data: notifications,
    });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const notification = await Notification.findOneAndUpdate(
      {
        _id: req.params.id,
        recipientId: req.user._id,
      },
      { isRead: true },
      { new: true }
    );

    if (!notification) {
      return next(new AppError('Notification not found', 404, 'NOT_FOUND'));
    }

    res.status(200).json({
      success: true,
      data: notification,
    });
  } catch (err) {
    next(err);
  }
}

export async function createWorkspaceNotification({ workspaceId, actorId, activityId, message, io }) {
  try {
    const recipients = await User.find({
      workspaceId,
      isActive: true,
      _id: { $ne: actorId },
    }).select('_id');

    if (!recipients.length) return;

    const docs = recipients.map((u) => ({
      recipientId: u._id,
      activityId,
      message,
      isRead: false,
    }));

    const created = await Notification.insertMany(docs);

    if (io) {
      for (const notif of created) {
        io.to(`user:${notif.recipientId}`).emit('notification:new', notif);
      }
    }
  } catch (err) {
    console.error('Failed to dispatch workspace notifications:', err.message);
  }
}