/**
 * Admin Routes
 * Handles administrative operations for guides and licenses
 */

import { Router } from 'express';
import type { Response } from 'express';
import {
  authenticate,
  requireAdmin,
  asyncHandler,
  validateBody,
  validateParams,
  validateQuery,
} from '../middleware/index.js';
import { guideService, licenseService } from '../services/index.js';
import {
  guideIdParamSchema,
  licenseIdParamSchema,
  paginationSchema,
} from '../validators/schemas.js';
import type { AuthenticatedRequest } from '../types/index.js';
import { z } from 'zod';

const router = Router();

// ========================
// Validation Schemas
// ========================

const adminGuideListSchema = z.object({
  status: z.enum(['all', 'verified', 'pending', 'suspended']).optional(),
  search: z.string().max(200).optional(),
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 0))
    .pipe(z.number().min(0)),
  pageSize: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 20))
    .pipe(z.number().min(1).max(100)),
});

const verifyGuideSchema = z.object({
  notes: z.string().max(1000).optional(),
  verificationLevel: z.enum(['FULL', 'PARTIAL']).optional(),
});

const suspendGuideSchema = z.object({
  reason: z.string().min(1).max(1000),
  duration: z.enum(['TEMPORARY', 'PERMANENT']).optional(),
  notifyGuide: z.boolean().optional(),
});

const unsuspendGuideSchema = z.object({
  notes: z.string().max(1000).optional(),
});

const rejectLicenseSchema = z.object({
  reason: z.string().min(1).max(1000),
  allowResubmission: z.boolean().optional(),
});

// ========================
// Guide Admin Routes
// ========================

/**
 * @swagger
 * /api/admin/guides:
 *   get:
 *     summary: List all guides with filtering
 *     description: Retrieve all guides with optional filtering by status and search (Admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [all, verified, pending, suspended]
 *           default: all
 *         description: Filter by guide status
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *           maxLength: 200
 *         description: Search by guide name or email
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
 *         description: Guides list retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 */
router.get(
  '/guides',
  authenticate,
  requireAdmin,
  validateQuery(adminGuideListSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await guideService.getAllGuides(req.query as never);
    res.json(result);
  })
);

/**
 * @swagger
 * /api/admin/guides/{id}:
 *   get:
 *     summary: Get detailed guide information
 *     description: Retrieve comprehensive guide profile including licenses, areas, and admin notes (Admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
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
 *         description: Guide details retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/AdminGuideProfile'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/guides/:id',
  authenticate,
  requireAdmin,
  validateParams(guideIdParamSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guide = await guideService.getGuideAdminDetails(req.params.id);
    res.json({
      success: true,
      data: guide,
    });
  })
);

/**
 * @swagger
 * /api/admin/guides/{id}/verify:
 *   post:
 *     summary: Verify a guide
 *     description: Mark a guide as verified, allowing them to appear in search results and accept bookings (Admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Guide ID
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               notes:
 *                 type: string
 *                 maxLength: 1000
 *                 description: Admin notes about the verification
 *               verificationLevel:
 *                 type: string
 *                 enum: [FULL, PARTIAL]
 *                 description: Level of verification granted
 *     responses:
 *       200:
 *         description: Guide verified successfully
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
router.post(
  '/guides/:id/verify',
  authenticate,
  requireAdmin,
  validateParams(guideIdParamSchema),
  validateBody(verifyGuideSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await guideService.verifyGuide(
      req.params.id,
      req.body.notes,
      req.user!.id
    );
    res.json({
      success: true,
      data: result,
    });
  })
);

/**
 * @swagger
 * /api/admin/guides/{id}/suspend:
 *   post:
 *     summary: Suspend a guide
 *     description: Suspend a guide, preventing them from appearing in search results or accepting new bookings (Admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Guide ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - reason
 *             properties:
 *               reason:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 1000
 *                 description: Reason for suspension
 *               duration:
 *                 type: string
 *                 enum: [TEMPORARY, PERMANENT]
 *                 description: Duration of suspension
 *               notifyGuide:
 *                 type: boolean
 *                 description: Whether to notify the guide via email
 *     responses:
 *       200:
 *         description: Guide suspended successfully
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
router.post(
  '/guides/:id/suspend',
  authenticate,
  requireAdmin,
  validateParams(guideIdParamSchema),
  validateBody(suspendGuideSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await guideService.suspendGuide(
      req.params.id,
      req.body.reason,
      req.user!.id
    );
    res.json({
      success: true,
      data: result,
    });
  })
);

/**
 * @swagger
 * /api/admin/guides/{id}/unsuspend:
 *   post:
 *     summary: Unsuspend a guide
 *     description: Remove suspension from a guide, restoring their ability to appear in search and accept bookings (Admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Guide ID
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               notes:
 *                 type: string
 *                 maxLength: 1000
 *                 description: Admin notes about the unsuspension
 *     responses:
 *       200:
 *         description: Guide unsuspended successfully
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
router.post(
  '/guides/:id/unsuspend',
  authenticate,
  requireAdmin,
  validateParams(guideIdParamSchema),
  validateBody(unsuspendGuideSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await guideService.unsuspendGuide(
      req.params.id,
      req.body.notes,
      req.user!.id
    );
    res.json({
      success: true,
      data: result,
    });
  })
);

// ========================
// License Admin Routes
// ========================

/**
 * @swagger
 * /api/admin/licenses/pending:
 *   get:
 *     summary: Get pending licenses for review
 *     description: Retrieve all licenses awaiting admin verification (Admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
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
 *         description: Pending licenses retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedResponse'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 */
router.get(
  '/licenses/pending',
  authenticate,
  requireAdmin,
  validateQuery(paginationSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { page, pageSize } = req.query as unknown as { page: number; pageSize: number };
    const result = await licenseService.getPendingLicenses(page, pageSize);
    res.json(result);
  })
);

/**
 * @swagger
 * /api/admin/licenses/{id}/verify:
 *   post:
 *     summary: Verify a license
 *     description: Mark a license as verified (Admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: License ID
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               notes:
 *                 type: string
 *                 maxLength: 1000
 *                 description: Admin notes about the verification
 *     responses:
 *       200:
 *         description: License verified successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/License'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.post(
  '/licenses/:id/verify',
  authenticate,
  requireAdmin,
  validateParams(licenseIdParamSchema),
  validateBody(z.object({ notes: z.string().max(1000).optional() })),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const license = await licenseService.verifyLicense(
      req.params.id,
      { status: 'VERIFIED', adminNotes: req.body.notes },
      req.user!.id
    );
    res.json({
      success: true,
      data: license,
    });
  })
);

/**
 * @swagger
 * /api/admin/licenses/{id}/reject:
 *   post:
 *     summary: Reject a license
 *     description: Mark a license as rejected with a reason (Admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: License ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - reason
 *             properties:
 *               reason:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 1000
 *                 description: Reason for rejection
 *               allowResubmission:
 *                 type: boolean
 *                 description: Whether the guide can resubmit this license
 *     responses:
 *       200:
 *         description: License rejected successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/License'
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
  '/licenses/:id/reject',
  authenticate,
  requireAdmin,
  validateParams(licenseIdParamSchema),
  validateBody(rejectLicenseSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const license = await licenseService.rejectLicense(
      req.params.id,
      req.body.reason,
      req.user!.id
    );
    res.json({
      success: true,
      data: license,
    });
  })
);

export default router;
