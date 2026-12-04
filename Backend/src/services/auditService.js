import AuditLog from '../models/AuditLog.js';

export function getClientIp(req) {
  return (
    req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    ''
  );
}

export async function recordAuditLog({
  req = null,
  userId = null,
  workspaceId = null,
  event,
  outcome = 'success',
  meta = {},
}) {
  try {
    await AuditLog.create({
      userId,
      workspaceId,
      event,
      outcome,
      ip: req ? getClientIp(req) : '',
      userAgent: req ? (req.headers['user-agent'] || '').slice(0, 300) : '',
      meta,
    });
  } catch (err) {
    console.error('Failed to write audit log:', err.message);
  }
}