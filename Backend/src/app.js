import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { globalRateLimiter, authLimiter } from './middleware/rateLimiters.js';
import nosqlSanitize from './middleware/nosqlSanitize.js';
import authRoutes from './routes/authRoutes.js';
import assignmentRoutes from './routes/assignmentRoutes.js';
import attachmentRoutes from './routes/attachmentRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import realtimeRoutes from './routes/realtimeRoutes.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(globalRateLimiter);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(nosqlSanitize);

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    app: process.env.APP_NAME || 'CampusNest',
    env: process.env.NODE_ENV || 'development',
    status: 'ok',
  });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/assignments', attachmentRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/realtime', realtimeRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;