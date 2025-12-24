/**
 * Guide Routes
 * Handles guide profile management endpoints
 */

import { Router } from 'express';
import type { Response } from 'express';
import {
  authenticate,
  optionalAuth,
  requireGuide,
  asyncHandler,
  validateBody,
  validateQuery,
  validateParams,
} from '../middleware/index.js';
import { guideService, reviewService } from '../services/index.js';
import {
  createGuideSchema,
  updateGuideSchema,
  guideSearchSchema,
  guideIdParamSchema,
  paginationSchema,
  featuredGuidesSchema,
  statisticsQuerySchema,
} from '../validators/schemas.js';
import type { AuthenticatedRequest } from '../types/index.js';

const router = Router();

/**
 * @swagger
 * /guides/featured:
 *   get:
 *     summary: Get featured guides
 *     description: Returns a list of top-rated, verified guides for homepage display
 *     tags: [Guides]
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 20
 *           default: 6
 *         description: Number of featured guides to return
 *     responses:
 *       200:
 *         description: List of featured guides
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
 *                     $ref: '#/components/schemas/GuidePublicProfile'
 */
router.get(
  '/featured',
  validateQuery(featuredGuidesSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { limit } = req.query as unknown as { limit: number };
    const guides = await guideService.getFeaturedGuides(limit);
    res.json({
      success: true,
      data: guides,
    });
  })
);

/**
 * @swagger
 * /guides:
 *   post:
 *     summary: Create guide profile
 *     description: Create a new guide profile for the authenticated user. Requires GUIDE role.
 *     tags: [Guides]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateGuideInput'
 *     responses:
 *       201:
 *         description: Guide profile created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/GuideProfile'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       409:
 *         $ref: '#/components/responses/Conflict'
 */
router.post(
  '/',
  authenticate,
  requireGuide,
  validateBody(createGuideSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guide = await guideService.createGuide(req.user!.id, req.body);
    res.status(201).json({
      success: true,
      data: guide,
    });
  })
);

/**
 * @swagger
 * /guides/me:
 *   get:
 *     summary: Get own guide profile
 *     description: Returns the authenticated user's guide profile
 *     tags: [Guides]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Guide profile retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/GuideProfile'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/me',
  authenticate,
  requireGuide,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guide = await guideService.getGuideByUserId(req.user!.id);
    res.json({
      success: true,
      data: guide,
    });
  })
);

/**
 * @swagger
 * /guides/me:
 *   put:
 *     summary: Update own guide profile
 *     description: Update the authenticated user's guide profile
 *     tags: [Guides]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateGuideInput'
 *     responses:
 *       200:
 *         description: Guide profile updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/GuideProfile'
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
  '/me',
  authenticate,
  requireGuide,
  validateBody(updateGuideSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guide = await guideService.updateGuide(req.user!.id, req.body);
    res.json({
      success: true,
      data: guide,
    });
  })
);

/**
 * @swagger
 * /guides/me:
 *   delete:
 *     summary: Deactivate own guide profile
 *     description: Deactivate the authenticated user's guide profile. Cannot be done if there are active bookings.
 *     tags: [Guides]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       204:
 *         description: Guide profile deactivated successfully
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.delete(
  '/me',
  authenticate,
  requireGuide,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    await guideService.deactivateGuide(req.user!.id);
    res.status(204).send();
  })
);

/**
 * @swagger
 * /guides/me/statistics:
 *   get:
 *     summary: Get guide statistics
 *     description: Returns statistics dashboard data for the authenticated guide including bookings, earnings, ratings, and performance metrics
 *     tags: [Guides]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: period
 *         schema:
 *           type: string
 *           enum: [week, month, year, all]
 *           default: month
 *         description: Time period for statistics
 *     responses:
 *       200:
 *         description: Statistics retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/GuideStatistics'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/me/statistics',
  authenticate,
  requireGuide,
  validateQuery(statisticsQuerySchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { period } = req.query as unknown as {
      period: 'week' | 'month' | 'year' | 'all';
    };

    // Get guide ID for current user
    const guideId = await guideService.getGuideIdByUserId(req.user!.id);
    if (!guideId) {
      res.status(404).json({
        success: false,
        message: 'Guide profile not found',
      });
      return;
    }

    const statistics = await guideService.getGuideStatistics(guideId, period);
    res.json({
      success: true,
      data: statistics,
    });
  })
);

/**
 * @swagger
 * /guides:
 *   get:
 *     summary: Search guides
 *     description: Search and list guides with filtering, sorting, and pagination. Public endpoint with optional authentication for enhanced features.
 *     tags: [Guides]
 *     parameters:
 *       - in: query
 *         name: countryCode
 *         schema:
 *           type: string
 *           minLength: 2
 *           maxLength: 2
 *         description: Filter by country code (ISO 3166-1 alpha-2)
 *         example: LK
 *       - in: query
 *         name: regionCode
 *         schema:
 *           type: string
 *         description: Filter by region code
 *         example: WP
 *       - in: query
 *         name: city
 *         schema:
 *           type: string
 *         description: Filter by city name (partial match)
 *         example: Colombo
 *       - in: query
 *         name: areaId
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Filter by specific area ID
 *       - in: query
 *         name: minRate
 *         schema:
 *           type: number
 *         description: Minimum per-day rate
 *       - in: query
 *         name: maxRate
 *         schema:
 *           type: number
 *         description: Maximum per-day rate
 *       - in: query
 *         name: currencyCode
 *         schema:
 *           type: string
 *           minLength: 3
 *           maxLength: 3
 *         description: Filter by currency code
 *         example: USD
 *       - in: query
 *         name: languages
 *         schema:
 *           type: string
 *         description: Comma-separated list of languages
 *         example: English,Sinhala
 *       - in: query
 *         name: verified
 *         schema:
 *           type: boolean
 *         description: Filter by verification status
 *       - in: query
 *         name: available
 *         schema:
 *           type: boolean
 *         description: Filter by availability (requires startDate and endDate)
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Start date for availability check
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *         description: End date for availability check
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 0
 *           default: 0
 *         description: Page number (0-indexed)
 *       - in: query
 *         name: pageSize
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *         description: Number of results per page
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [rating, rate, reviews, newest]
 *         description: Field to sort by
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *         description: Sort order
 *     responses:
 *       200:
 *         description: Paginated list of guides
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/PaginatedResponse'
 *                 - type: object
 *                   properties:
 *                     content:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/GuidePublicProfile'
 */
router.get(
  '/',
  optionalAuth,
  validateQuery(guideSearchSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await guideService.searchGuides(req.query as never);
    res.json(result);
  })
);

/**
 * @swagger
 * /guides/{id}:
 *   get:
 *     summary: Get guide public profile
 *     description: Returns the public profile of a guide by ID
 *     tags: [Guides]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Guide ID
 *     responses:
 *       200:
 *         description: Guide profile retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/GuidePublicProfile'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/:id',
  optionalAuth,
  validateParams(guideIdParamSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guide = await guideService.getGuidePublicProfile(req.params.id);
    res.json({
      success: true,
      data: guide,
    });
  })
);

/**
 * @swagger
 * /guides/{id}/reviews:
 *   get:
 *     summary: Get guide reviews
 *     description: Returns paginated reviews for a guide
 *     tags: [Reviews]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Guide ID
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 0
 *           default: 0
 *         description: Page number
 *       - in: query
 *         name: pageSize
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *         description: Results per page
 *     responses:
 *       200:
 *         description: Paginated list of reviews
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/PaginatedResponse'
 *                 - type: object
 *                   properties:
 *                     content:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/GuideReview'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/:id/reviews',
  validateParams(guideIdParamSchema),
  validateQuery(paginationSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { page, pageSize } = req.query as unknown as { page: number; pageSize: number };
    const result = await reviewService.getGuideReviews(req.params.id, page, pageSize);
    res.json(result);
  })
);

/**
 * @swagger
 * /guides/{id}/review-summary:
 *   get:
 *     summary: Get guide review summary
 *     description: Returns review statistics including average rating and rating distribution
 *     tags: [Reviews]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Guide ID
 *     responses:
 *       200:
 *         description: Review summary retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/ReviewSummary'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/:id/review-summary',
  validateParams(guideIdParamSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const summary = await reviewService.getGuideReviewSummary(req.params.id);
    res.json({
      success: true,
      data: summary,
    });
  })
);

export default router;
