import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import Session from '../models/Session.js';
import User from '../models/User.js';
import Message from '../models/Message.js';
import { hashToken } from '../middleware/authenticate.js';
import { sanitizeText } from '../utils/sanitizeOutput.js';
import { createCorsOptions } from '../utils/corsConfig.js';

let ioInstance = null;

function parseCookieHeader(cookieHeader = '') {
  const cookies = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      cookies[key] = val;
    }
  }
  return cookies;
}

export function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: createCorsOptions(),
  });

  io.use(async (socket, next) => {
    try {
      const cookieName = process.env.COOKIE_NAME || 'cn_session';
      const cookies = parseCookieHeader(socket.handshake.headers?.cookie || '');
      const token = cookies[cookieName];

      if (!token) {
        return next(new Error('UNAUTHENTICATED'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET, {
        algorithms: ['HS256'],
      });

      const session = await Session.findOne({
        tokenHash: hashToken(token),
        userId: decoded.sub,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      });

      if (!session) {
        return next(new Error('SESSION_INVALID'));
      }

      const user = await User.findById(decoded.sub).select('-passwordHash');
      if (!user || !user.isActive) {
        return next(new Error('USER_INACTIVE'));
      }

      socket.user = user;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const workspaceRoom = `workspace:${socket.user.workspaceId}`;
    const userRoom = `user:${socket.user._id}`;

    socket.join(workspaceRoom);
    socket.join(userRoom);

    socket.on('chat:send', async (payload = {}) => {
      try {
        const cleanText = sanitizeText(payload.text || '');
        if (!cleanText || cleanText.length > 2000) return;

        const room =
          typeof payload.room === 'string' && payload.room.trim()
            ? payload.room.trim().slice(0, 80)
            : 'general';

        const saved = await Message.create({
          workspaceId: socket.user.workspaceId,
          senderId: socket.user._id,
          room,
          text: cleanText,
        });

        await saved.populate('senderId', 'name email role');
        io.to(workspaceRoom).emit('chat:message', saved);
      } catch (err) {
        console.error('Socket chat:send error:', err.message);
      }
    });
  });

  ioInstance = io;
  return io;
}

export function attachSocketGateway(httpServer) {
  return initSocketServer(httpServer);
}

export function getIO() {
  return ioInstance;
}

export function emitToWorkspace(workspaceId, event, payload) {
  if (!ioInstance || !workspaceId) return;
  ioInstance.to(`workspace:${workspaceId}`).emit(event, payload);
}