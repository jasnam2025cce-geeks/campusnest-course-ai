import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import Session from '../models/Session.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export default async function authenticate(req, _res, next) {
  try {
    const cookieName = process.env.COOKIE_NAME || 'cn_session';
    const token = req.cookies?.[cookieName];

    if (!token) {
      return next(new AppError('Authentication required', 401, 'UNAUTHENTICATED'));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
    });

    const tokenHash = hashToken(token);
    const session = await Session.findOne({
      tokenHash,
      userId: decoded.sub,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!session) {
      return next(new AppError('Session is invalid or expired', 401, 'SESSION_INVALID'));
    }

    const user = await User.findById(decoded.sub).select('-passwordHash');
    if (!user || !user.isActive) {
      return next(new AppError('User account is inactive or not found', 401, 'USER_INACTIVE'));
    }

    req.user = user;
    req.sessionId = session._id;
    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return next(new AppError('Invalid or expired token', 401, 'TOKEN_INVALID'));
    }
    next(err);
  }
}