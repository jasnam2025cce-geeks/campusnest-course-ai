import AppError from './AppError.js';

export function getAllowedOrigins() {
  const raw =
    process.env.CLIENT_ORIGINS ||
    process.env.CLIENT_ORIGIN ||
    'http://localhost:5173';

  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function createCorsOptions() {
  const allowedSet = new Set(getAllowedOrigins().map((origin) => origin.toLowerCase()));

  return {
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }

      const normalized = origin.trim().replace(/\/+$/, '').toLowerCase();
      if (allowedSet.has(normalized)) {
        return callback(null, true);
      }

      return callback(
        new AppError(`Origin not allowed by CORS: ${origin}`, 403, 'CORS_ORIGIN_DENIED')
      );
    },
    credentials: true,
  };
}
