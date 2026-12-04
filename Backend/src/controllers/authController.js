import Workspace from '../models/Workspace.js';
import {
  getCookieOptions,
  registerWorkspaceAndAdmin,
  loginUser,
  logoutUser,
} from '../services/authService.js';

function getCookieName() {
  return process.env.COOKIE_NAME || 'cn_session';
}

export async function register(req, res, next) {
  try {
    const result = await registerWorkspaceAndAdmin({
      ...req.body,
      req,
    });

    res.cookie(getCookieName(), result.token, getCookieOptions());
    res.status(201).json({
      success: true,
      data: {
        user: result.user,
        workspace: result.workspace,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const result = await loginUser({
      ...req.body,
      req,
    });

    res.cookie(getCookieName(), result.token, getCookieOptions());
    res.status(200).json({
      success: true,
      data: {
        user: result.user,
        workspace: result.workspace,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res, next) {
  try {
    await logoutUser({
      sessionId: req.sessionId,
      user: req.user,
      req,
    });

    res.clearCookie(getCookieName(), {
      ...getCookieOptions(),
      maxAge: undefined,
    });
    res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (err) {
    next(err);
  }
}

export async function me(req, res, next) {
  try {
    const workspace = await Workspace.findById(req.user.workspaceId);
    res.status(200).json({
      success: true,
      data: {
        user: {
          id: req.user._id,
          name: req.user.name,
          email: req.user.email,
          role: req.user.role,
          workspaceId: req.user.workspaceId,
        },
        workspace: workspace
          ? {
              id: workspace._id,
              name: workspace.name,
              slug: workspace.slug,
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
}