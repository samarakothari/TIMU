import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { ah, errorMiddleware, notFound } from './lib/errors.js';
import { sessionMiddleware, csrfGuard } from './lib/auth.js';
import { limit } from './lib/ratelimit.js';
import authRoutes from './routes/auth.js';
import postRoutes from './routes/posts.js';
import { postComments, comments } from './routes/comments.js';
import feedRoutes from './routes/feed.js';
import { users, me } from './routes/users.js';
import chatRoutes from './routes/chats.js';
import { advice } from './routes/advice.js';
import { counter } from './lib/counter.js';
import { notifications, inbox } from './routes/notifications.js';
import { reports, appeals } from './routes/reports.js';
import uploadRoutes from './routes/uploads.js';
import adminRoutes from './routes/admin.js';
import { support, supportAdmin } from './routes/support.js';
import { REACTIONS, PURPOSES, POST_TYPES, BADGES } from './lib/content.js';
import { REPORT_REASONS, CRISIS_RESOURCES } from './lib/moderation.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({
    origin: (origin, cb) => (!origin || config.clientOrigins.includes(origin) ? cb(null, true) : cb(new Error('Not allowed by CORS'))),
    credentials: true,
  }));
  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: '200kb' }));

  app.use('/uploads', express.static(config.uploadDir, { maxAge: '30d', immutable: true, fallthrough: false }));
  app.get('/api/health', (_req, res) => res.json({ ok: true, version: '2.0.0' }));

  const api = express.Router();
  api.use(sessionMiddleware);
  api.use(limit('api'));
  api.use(csrfGuard);
  api.get('/meta', (_req, res) => res.json({ reactions: REACTIONS, purposes: PURPOSES, postTypes: POST_TYPES, badges: BADGES, reportReasons: REPORT_REASONS, crisisResources: CRISIS_RESOURCES }));
  api.use('/auth', authRoutes);
  api.use('/posts/:postId/comments', postComments);
  api.use('/posts', postRoutes);
  api.use('/comments', comments);
  api.use('/users', users);
  api.use('/me', me);
  api.use('/chats', chatRoutes);
  api.use('/advice', advice);
  api.get('/counter', ah(async (_req, res) => res.json(await counter())));
  api.use('/notifications', notifications);
  api.use('/inbox', inbox);
  api.use('/reports', reports);
  api.use('/appeals', appeals);
  api.use('/uploads', uploadRoutes);
  api.use('/support', support);
  api.use('/admin/support', supportAdmin);
  api.use('/admin', adminRoutes);
  api.use('/', feedRoutes);
  api.use((_req, _res, next) => next(notFound('No such endpoint.')));
  app.use('/api', api);
  app.use(errorMiddleware);
  return app;
}
