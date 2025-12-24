/**
 * Availability Routes
 * Handles guide availability management endpoints
 */

import { Router } from 'express';
import type { Response } from 'express';
import {
  authenticate,
  requireGuide,
  asyncHandler,
  validateBody,
  validateParams,
  validateQuery,
} from '../middleware/index.js';
import { availabilityService, guideService } from '../services/index.js';
import {
  setAvailabilitySchema,
  bulkAvailabilitySchema,
  availabilityQuerySchema,
  guideIdParamSchema,
} from '../validators/schemas.js';
import type { AuthenticatedRequest } from '../types/index.js';
import { NotFoundError } from '../middleware/errors.js';

const router = Router();

/**
 * @swagger
 * /api/guides/{id}/availability:
 *   get:
 *     summary: Get guide availability calendar
 *     description: Retrieve availability blocks for a guide within a date range (public endpoint)
 *     tags: [Availability]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Guide ID
 *       - in: query
 *         name: startDate
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *         description: Start date (YYYY-MM-DD)
 *       - in: query
 *         name: endDate
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *         description: End date (YYYY-MM-DD)
 *     responses:
 *       200:
 *         description: Availability retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/AvailabilityBlock'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/guides/:id/availability',
  validateParams(guideIdParamSchema),
  validateQuery(availabilityQuerySchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { startDate, endDate } = req.query as {
      startDate: string;
      endDate: string;
    };

    const availability = await availabilityService.getAvailability(
      req.params.id,
      startDate,
      endDate
    );

    res.json({
      success: true,
      data: availability,
    });
  })
);

/**
 * @swagger
 * /api/guides/{id}/available-dates:
 *   get:
 *     summary: Get available dates for a guide
 *     description: Retrieve list of dates when guide is available within a date range (public endpoint)
 *     tags: [Availability]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Guide ID
 *       - in: query
 *         name: startDate
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *         description: Start date (YYYY-MM-DD)
 *       - in: query
 *         name: endDate
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *         description: End date (YYYY-MM-DD)
 *     responses:
 *       200:
 *         description: Available dates retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: array
 *                   items:
 *                     type: string
 *                     format: date
 *                   example: ["2024-03-15", "2024-03-16", "2024-03-18"]
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/guides/:id/available-dates',
  validateParams(guideIdParamSchema),
  validateQuery(availabilityQuerySchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { startDate, endDate } = req.query as {
      startDate: string;
      endDate: string;
    };

    const dates = await availabilityService.getAvailableDates(
      req.params.id,
      startDate,
      endDate
    );

    res.json({
      success: true,
      data: dates,
    });
  })
);

/**
 * @swagger
 * /api/guides/{id}/booked-dates:
 *   get:
 *     summary: Get booked dates for a guide
 *     description: Retrieve list of dates when guide has confirmed bookings within a date range
 *     tags: [Availability]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Guide ID
 *       - in: query
 *         name: startDate
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *         description: Start date (YYYY-MM-DD)
 *       - in: query
 *         name: endDate
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *         description: End date (YYYY-MM-DD)
 *     responses:
 *       200:
 *         description: Booked dates retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: array
 *                   items:
 *                     type: string
 *                     format: date
 *                   example: ["2024-03-17", "2024-03-20"]
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/guides/:id/booked-dates',
  validateParams(guideIdParamSchema),
  validateQuery(availabilityQuerySchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { startDate, endDate } = req.query as {
      startDate: string;
      endDate: string;
    };

    const dates = await availabilityService.getBookedDates(
      req.params.id,
      startDate,
      endDate
    );

    res.json({
      success: true,
      data: dates,
    });
  })
);

/**
 * @swagger
 * /api/guides/{id}/check-availability:
 *   get:
 *     summary: Check if guide is available for date range
 *     description: Check if a guide is available for all dates within the specified range
 *     tags: [Availability]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Guide ID
 *       - in: query
 *         name: startDate
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *         description: Start date (YYYY-MM-DD)
 *       - in: query
 *         name: endDate
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *         description: End date (YYYY-MM-DD)
 *     responses:
 *       200:
 *         description: Availability check result
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     available:
 *                       type: boolean
 *                       description: Whether the guide is available for the entire date range
 *                       example: true
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/guides/:id/check-availability',
  validateParams(guideIdParamSchema),
  validateQuery(availabilityQuerySchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { startDate, endDate } = req.query as {
      startDate: string;
      endDate: string;
    };

    const isAvailable = await availabilityService.isGuideAvailable(
      req.params.id,
      startDate,
      endDate
    );

    res.json({
      success: true,
      data: { available: isAvailable },
    });
  })
);

/**
 * @swagger
 * /api/guides/me/availability:
 *   get:
 *     summary: Get own availability
 *     description: Retrieve availability blocks for the authenticated guide
 *     tags: [Availability]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: startDate
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *         description: Start date (YYYY-MM-DD)
 *       - in: query
 *         name: endDate
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *         description: End date (YYYY-MM-DD)
 *     responses:
 *       200:
 *         description: Availability retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/AvailabilityBlock'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/guides/me/availability',
  authenticate,
  requireGuide,
  validateQuery(availabilityQuerySchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guideId = await guideService.getGuideIdByUserId(req.user!.id);
    if (!guideId) {
      throw new NotFoundError('Guide profile not found');
    }

    const { startDate, endDate } = req.query as {
      startDate: string;
      endDate: string;
    };

    const availability = await availabilityService.getAvailability(
      guideId,
      startDate,
      endDate
    );

    res.json({
      success: true,
      data: availability,
    });
  })
);

/**
 * @swagger
 * /api/guides/me/availability:
 *   put:
 *     summary: Set availability for a single date
 *     description: Set or update availability status for a specific date
 *     tags: [Availability]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/SetAvailabilityInput'
 *     responses:
 *       200:
 *         description: Availability updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/AvailabilityBlock'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.put(
  '/guides/me/availability',
  authenticate,
  requireGuide,
  validateBody(setAvailabilitySchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guideId = await guideService.getGuideIdByUserId(req.user!.id);
    if (!guideId) {
      throw new NotFoundError('Guide profile not found');
    }

    const block = await availabilityService.setAvailability(guideId, req.body);

    res.json({
      success: true,
      data: block,
    });
  })
);

/**
 * @swagger
 * /api/guides/me/availability/bulk:
 *   post:
 *     summary: Set availability for a date range
 *     description: Bulk update availability status for multiple dates in a range
 *     tags: [Availability]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/BulkAvailabilityInput'
 *     responses:
 *       200:
 *         description: Bulk availability updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     created:
 *                       type: integer
 *                       description: Number of availability blocks created
 *                       example: 7
 *                     updated:
 *                       type: integer
 *                       description: Number of availability blocks updated
 *                       example: 3
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.post(
  '/guides/me/availability/bulk',
  authenticate,
  requireGuide,
  validateBody(bulkAvailabilitySchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guideId = await guideService.getGuideIdByUserId(req.user!.id);
    if (!guideId) {
      throw new NotFoundError('Guide profile not found');
    }

    const result = await availabilityService.setBulkAvailability(guideId, req.body);

    res.json({
      success: true,
      data: result,
    });
  })
);

export default router;
