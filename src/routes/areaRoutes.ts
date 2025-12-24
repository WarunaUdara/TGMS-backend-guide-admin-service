/**
 * Area Routes
 * Handles geographic area management endpoints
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
import { areaService, guideService } from '../services/index.js';
import {
  areaSearchSchema,
  addGuideAreaSchema,
  areaIdParamSchema,
  guideIdParamSchema,
} from '../validators/schemas.js';
import type { AuthenticatedRequest } from '../types/index.js';
import { NotFoundError } from '../middleware/errors.js';
import { z } from 'zod';

const router = Router();

/**
 * @swagger
 * /api/areas:
 *   get:
 *     summary: Search and list areas
 *     description: Search for geographic areas with optional filters (public endpoint)
 *     tags: [Areas]
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search term for area name
 *       - in: query
 *         name: level
 *         schema:
 *           type: string
 *           enum: [COUNTRY, REGION, CITY, DISTRICT, LANDMARK]
 *         description: Filter by area level
 *       - in: query
 *         name: countryCode
 *         schema:
 *           type: string
 *         description: Filter by country code (2 letters)
 *       - in: query
 *         name: parentId
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Filter by parent area ID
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
 *         description: Number of items per page
 *     responses:
 *       200:
 *         description: Areas retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedResponse'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 */
router.get(
  '/',
  validateQuery(areaSearchSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await areaService.searchAreas(req.query as never);
    res.json(result);
  })
);

/**
 * @swagger
 * /api/areas/popular:
 *   get:
 *     summary: Get popular areas
 *     description: Retrieve the most popular tourist areas based on guide activity
 *     tags: [Areas]
 *     responses:
 *       200:
 *         description: Popular areas retrieved successfully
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
 *                     $ref: '#/components/schemas/Area'
 */
router.get(
  '/popular',
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const areas = await areaService.getPopularAreas(10);
    res.json({
      success: true,
      data: areas,
    });
  })
);

/**
 * @swagger
 * /api/areas/countries/{countryCode}/regions:
 *   get:
 *     summary: Get regions for a country
 *     description: Retrieve all regions/states/provinces within a specific country
 *     tags: [Areas]
 *     parameters:
 *       - in: path
 *         name: countryCode
 *         required: true
 *         schema:
 *           type: string
 *           minLength: 2
 *           maxLength: 2
 *         description: ISO 3166-1 alpha-2 country code (e.g., JP, US, FR)
 *     responses:
 *       200:
 *         description: Regions retrieved successfully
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
 *                     $ref: '#/components/schemas/Area'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 */
router.get(
  '/countries/:countryCode/regions',
  validateParams(z.object({ countryCode: z.string().length(2).toUpperCase() })),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const regions = await areaService.getRegions(req.params.countryCode);
    res.json({
      success: true,
      data: regions,
    });
  })
);

/**
 * @swagger
 * /api/areas/countries/{countryCode}/regions/{regionCode}/cities:
 *   get:
 *     summary: Get cities for a region
 *     description: Retrieve all cities within a specific region
 *     tags: [Areas]
 *     parameters:
 *       - in: path
 *         name: countryCode
 *         required: true
 *         schema:
 *           type: string
 *           minLength: 2
 *           maxLength: 2
 *         description: ISO 3166-1 alpha-2 country code (e.g., JP, US, FR)
 *       - in: path
 *         name: regionCode
 *         required: true
 *         schema:
 *           type: string
 *           maxLength: 50
 *         description: Region code or identifier
 *     responses:
 *       200:
 *         description: Cities retrieved successfully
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
 *                     $ref: '#/components/schemas/Area'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 */
router.get(
  '/countries/:countryCode/regions/:regionCode/cities',
  validateParams(
    z.object({
      countryCode: z.string().length(2).toUpperCase(),
      regionCode: z.string().max(50),
    })
  ),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const cities = await areaService.getCities(
      req.params.countryCode,
      req.params.regionCode
    );
    res.json({
      success: true,
      data: cities,
    });
  })
);

/**
 * @swagger
 * /api/areas/{id}:
 *   get:
 *     summary: Get area details
 *     description: Retrieve detailed information about a specific area
 *     tags: [Areas]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Area ID
 *     responses:
 *       200:
 *         description: Area details retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/Area'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/:id',
  validateParams(z.object({ id: z.string().uuid() })),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const area = await areaService.getAreaById(req.params.id);
    res.json({
      success: true,
      data: area,
    });
  })
);

/**
 * @swagger
 * /api/areas/guides/me/areas:
 *   get:
 *     summary: Get current guide's service areas
 *     description: Retrieve all service areas registered by the authenticated guide
 *     tags: [Areas]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Guide areas retrieved successfully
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
 *                     $ref: '#/components/schemas/GuideArea'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/guides/me/areas',
  authenticate,
  requireGuide,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guideId = await guideService.getGuideIdByUserId(req.user!.id);
    if (!guideId) {
      throw new NotFoundError('Guide profile not found');
    }

    const areas = await areaService.getGuideAreas(guideId);
    res.json({
      success: true,
      data: areas,
    });
  })
);

/**
 * @swagger
 * /api/areas/guides/me/areas:
 *   post:
 *     summary: Add an area to guide's service areas
 *     description: Register a new service area for the authenticated guide
 *     tags: [Areas]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AddGuideAreaInput'
 *     responses:
 *       201:
 *         description: Area added successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/GuideArea'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       409:
 *         $ref: '#/components/responses/Conflict'
 */
router.post(
  '/guides/me/areas',
  authenticate,
  requireGuide,
  validateBody(addGuideAreaSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guideId = await guideService.getGuideIdByUserId(req.user!.id);
    if (!guideId) {
      throw new NotFoundError('Guide profile not found. Create a profile first.');
    }

    const area = await areaService.addGuideArea(guideId, req.body);
    res.status(201).json({
      success: true,
      data: area,
    });
  })
);

/**
 * @swagger
 * /api/areas/guides/me/areas/{areaId}:
 *   delete:
 *     summary: Remove an area from guide's service areas
 *     description: Unregister a service area from the authenticated guide's profile
 *     tags: [Areas]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: areaId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Area ID to remove
 *     responses:
 *       204:
 *         description: Area removed successfully
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.delete(
  '/guides/me/areas/:areaId',
  authenticate,
  requireGuide,
  validateParams(areaIdParamSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guideId = await guideService.getGuideIdByUserId(req.user!.id);
    if (!guideId) {
      throw new NotFoundError('Guide profile not found');
    }

    await areaService.removeGuideArea(guideId, req.params.areaId);
    res.status(204).send();
  })
);

/**
 * @swagger
 * /api/areas/guides/{id}/areas:
 *   get:
 *     summary: Get a guide's service areas
 *     description: Retrieve all service areas for a specific guide (public endpoint)
 *     tags: [Areas]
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
 *         description: Guide areas retrieved successfully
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
 *                     $ref: '#/components/schemas/GuideArea'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/guides/:id/areas',
  validateParams(guideIdParamSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const areas = await areaService.getGuideAreas(req.params.id);
    res.json({
      success: true,
      data: areas,
    });
  })
);

export default router;
