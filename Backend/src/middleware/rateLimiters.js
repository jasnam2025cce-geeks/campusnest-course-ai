import rateLimit from 'express-rate-limit';

const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000;

export const globalRateLimiter = rateLimit({
  windowMs,
  max: Number(process.env.RATE_LIMIT_MAX_GLOBAL) || 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many requests, please try again later',
  },
});

export const authLimiter = rateLimit({
  windowMs,
  max: Number(process.env.RATE_LIMIT_MAX_AUTH) || 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'AUTH_RATE_LIMIT_EXCEEDED',
    message: 'Too many authentication attempts, please try again later',
  },
});

export const aiLimiter = rateLimit({
  windowMs,
  max: Number(process.env.RATE_LIMIT_MAX_AI) || 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'AI_RATE_LIMIT_EXCEEDED',
    message: 'AI request quota reached for this window, please try again later',
  },
});