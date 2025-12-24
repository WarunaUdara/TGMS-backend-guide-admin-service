/**
 * Health Check Routes
 */

import { Router } from 'express';
import type { Response, Request } from 'express';
import { checkDatabaseConnection } from '../lib/prisma.js';
import { asyncHandler } from '../middleware/index.js';

const router = Router();

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Basic health check
 *     description: Returns basic health status of the service
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Service is healthy
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: healthy
 *                 service:
 *                   type: string
 *                   example: tgms-guide-service
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 */
router.get(
  '/',
  asyncHandler(async (_req: Request, res: Response) => {
    res.json({
      status: 'healthy',
      service: 'tgms-guide-service',
      timestamp: new Date().toISOString(),
    });
  })
);

/**
 * @swagger
 * /health/ready:
 *   get:
 *     summary: Readiness check
 *     description: Checks if the service is ready to accept requests (includes database connectivity)
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Service is ready
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: healthy
 *                 service:
 *                   type: string
 *                   example: tgms-guide-service
 *                 checks:
 *                   type: object
 *                   properties:
 *                     database:
 *                       type: string
 *                       example: healthy
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *       503:
 *         description: Service is not ready
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: unhealthy
 *                 service:
 *                   type: string
 *                   example: tgms-guide-service
 *                 checks:
 *                   type: object
 *                   properties:
 *                     database:
 *                       type: string
 *                       example: unhealthy
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 */
router.get(
  '/ready',
  asyncHandler(async (_req: Request, res: Response) => {
    const dbHealthy = await checkDatabaseConnection();

    if (!dbHealthy) {
      res.status(503).json({
        status: 'unhealthy',
        service: 'tgms-guide-service',
        checks: {
          database: 'unhealthy',
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    res.json({
      status: 'healthy',
      service: 'tgms-guide-service',
      checks: {
        database: 'healthy',
      },
      timestamp: new Date().toISOString(),
    });
  })
);

/**
 * @swagger
 * /health/live:
 *   get:
 *     summary: Liveness check
 *     description: Simple liveness probe to check if the service is running
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Service is alive
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: alive
 *                 service:
 *                   type: string
 *                   example: tgms-guide-service
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 */
router.get('/live', (_req: Request, res: Response) => {
  res.json({
    status: 'alive',
    service: 'tgms-guide-service',
    timestamp: new Date().toISOString(),
  });
});

export default router;
