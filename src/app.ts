/**
 * Express Application Configuration
 * Main Express app setup with all middleware and routes
 */

import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import swaggerUi from 'swagger-ui-express';
import {
  errorHandler,
  notFoundHandler,
  requestLogger,
  standardLimiter,
  searchLimiter,
  uploadLimiter,
  adminLimiter,
} from './middleware/index.js';
import {
  guideRoutes,
  licenseRoutes,
  areaRoutes,
  availabilityRoutes,
  uploadRoutes,
  healthRoutes,
  adminRoutes,
} from './routes/index.js';
import { swaggerSpec } from './swagger/index.js';

/**
 * Creates and configures the Express application
 */
export function createApp(): Express {
  const app = express();

  // Trust proxy for Azure
  app.set('trust proxy', 1);

  // Security middleware
  app.use(
    helmet({
      contentSecurityPolicy: false, // Disabled for API and Swagger UI
      crossOriginEmbedderPolicy: false,
    })
  );

  // CORS configuration
  const corsOrigin = process.env.CORS_ORIGIN || '*';
  app.use(
    cors({
      origin: corsOrigin === '*' ? '*' : corsOrigin.split(','),
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
      exposedHeaders: ['X-Request-ID'],
      credentials: corsOrigin !== '*',
      maxAge: 86400, // 24 hours
    })
  );

  // Compression
  app.use(compression());

  // Body parsing
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Request logging (skip in test environment)
  if (process.env.NODE_ENV !== 'test') {
    app.use(requestLogger);
  }

  // Swagger UI - API Documentation
  // Available at /api/docs
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
      customCss: '.swagger-ui .topbar { display: none }',
      customSiteTitle: 'TGMS Guide Service API',
      swaggerOptions: {
        persistAuthorization: true,
        displayRequestDuration: true,
        filter: true,
        showExtensions: true,
        showCommonExtensions: true,
      },
    })
  );

  // Swagger JSON endpoint
  app.get('/api/docs.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
  });

  // Apply rate limiting globally
  // Health endpoints are excluded from rate limiting
  app.use('/api/guides', searchLimiter);
  app.use('/api/areas', searchLimiter);
  app.use('/api/uploads', uploadLimiter);
  app.use('/api/admin', adminLimiter);
  app.use('/api/licenses', standardLimiter);

  // Health check routes (no auth required, no rate limiting)
  app.use('/api/health', healthRoutes);

  // Guide routes
  app.use('/api/guides', guideRoutes);

  // Admin routes (must be before license routes to avoid conflicts)
  app.use('/api/admin', adminRoutes);

  // License routes
  app.use('/api/licenses', licenseRoutes);
  // Also mount guide-specific license routes under guides path
  app.use('/api/guides', licenseRoutes);

  // Area routes
  app.use('/api/areas', areaRoutes);
  // Guide area management is also under area routes
  app.use('/api', areaRoutes);

  // Availability routes
  app.use('/api', availabilityRoutes);

  // Upload routes
  app.use('/api/uploads', uploadRoutes);

  // 404 handler for unmatched routes
  app.use(notFoundHandler);

  // Global error handler
  app.use(errorHandler);

  return app;
}

export default createApp;
