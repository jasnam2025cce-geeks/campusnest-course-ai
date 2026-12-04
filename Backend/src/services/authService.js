import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Workspace from '../models/Workspace.js';
import User from '../models/User.js';
import Session from '../models/Session.js';
import AppError from '../utils/AppError.js';
import { hashToken } from '../middleware/authenticate.js';
import { recordAuditLog } from './auditService.js';

const MAX_FAILED_LOGINS = Number(process.env.MAX_FAILED_LOGINS) || 5;
const LOCKOUT_MINUTES = Number(process.env.LOCKOUT_MINUTES) || 15;

function slugifyWorkspaceName(name) {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'workspace'}-${suffix}`;
}

export function getCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  const sameSite =
    process.env.COOKIE_SAME_SITE || (isProd ? 'none' : 'lax');
  const secure =
    process.env.COOKIE_SECURE === 'true' || (isProd && sameSite === 'none');

  return {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  };
}

async function createSessionAndToken(user) {
  const jti = crypto.randomUUID();
  const expiresIn = process.env.JWT_EXPIRES_IN || '1d';

  const token = jwt.sign(
    {
      sub: user._id.toString(),
      wid: user.workspaceId.toString(),
      role: user.role,
      jti,
    },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn }
  );

  const decoded = jwt.decode(token);
  const expiresAt = decoded?.exp
    ? new Date(decoded.exp * 1000)
    : new Date(Date.now() + 24 * 60 * 60 * 1000);

  await Session.create({
    userId: user._id,
    tokenHash: hashToken(token),
    expiresAt,
    revokedAt: null,
  });

  return token;
}

export async function registerWorkspaceAndAdmin({
  workspaceName,
  name,
  email,
  password,
  req,
}) {
  const saltRounds = Math.max(10, Number(process.env.BCRYPT_SALT_ROUNDS) || 12);
  const passwordHash = await bcrypt.hash(password, saltRounds);

  const workspace = await Workspace.create({
    name: workspaceName,
    slug: slugifyWorkspaceName(workspaceName),
    status: 'active',
  });

  let user;
  try {
    user = await User.create({
      name,
      email: email.toLowerCase().trim(),
      passwordHash,
      role: 'admin',
      workspaceId: workspace._id,
      isActive: true,
      lastLoginAt: new Date(),
    });
  } catch (err) {
    await Workspace.findByIdAndDelete(workspace._id);
    throw err;
  }

  workspace.ownerId = user._id;
  await workspace.save();

  const token = await createSessionAndToken(user);

  await recordAuditLog({
    req,
    userId: user._id,
    workspaceId: workspace._id,
    event: 'workspace_register',
    outcome: 'success',
    meta: { email: user.email, workspaceSlug: workspace.slug },
  });

  return {
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      workspaceId: user.workspaceId,
    },
    workspace: {
      id: workspace._id,
      name: workspace.name,
      slug: workspace.slug,
    },
  };
}

export async function loginUser({ email, password, req }) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    await recordAuditLog({
      req,
      event: 'failed_login',
      outcome: 'failure',
      meta: { email: normalizedEmail, reason: 'user_not_found' },
    });
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    await recordAuditLog({
      req,
      userId: user._id,
      workspaceId: user.workspaceId,
      event: 'failed_login',
      outcome: 'failure',
      meta: { email: normalizedEmail, reason: 'account_locked' },
    });
    throw new AppError(
      'Account temporarily locked due to failed login attempts. Try again later.',
      423,
      'ACCOUNT_LOCKED'
    );
  }

  if (!user.isActive) {
    await recordAuditLog({
      req,
      userId: user._id,
      workspaceId: user.workspaceId,
      event: 'failed_login',
      outcome: 'failure',
      meta: { email: normalizedEmail, reason: 'account_inactive' },
    });
    throw new AppError('Account is inactive', 403, 'ACCOUNT_INACTIVE');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    user.failedLoginCount += 1;
    if (user.failedLoginCount >= MAX_FAILED_LOGINS) {
      user.lockUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000);
      user.failedLoginCount = 0;
    }
    await user.save();

    await recordAuditLog({
      req,
      userId: user._id,
      workspaceId: user.workspaceId,
      event: 'failed_login',
      outcome: 'failure',
      meta: { email: normalizedEmail, reason: 'bad_password' },
    });
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  user.failedLoginCount = 0;
  user.lockUntil = null;
  user.lastLoginAt = new Date();
  await user.save();

  const workspace = await Workspace.findById(user.workspaceId);
  const token = await createSessionAndToken(user);

  await recordAuditLog({
    req,
    userId: user._id,
    workspaceId: user.workspaceId,
    event: 'login',
    outcome: 'success',
    meta: { email: user.email },
  });

  return {
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      workspaceId: user.workspaceId,
    },
    workspace: workspace
      ? {
          id: workspace._id,
          name: workspace.name,
          slug: workspace.slug,
        }
      : null,
  };
}

export async function logoutUser({ sessionId, user, req }) {
  if (sessionId) {
    await Session.findByIdAndUpdate(sessionId, { revokedAt: new Date() });
  }

  if (user) {
    await recordAuditLog({
      req,
      userId: user._id,
      workspaceId: user.workspaceId,
      event: 'logout',
      outcome: 'success',
    });
  }
}