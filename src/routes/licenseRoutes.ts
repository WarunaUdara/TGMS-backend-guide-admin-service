/**
 * License Routes
 * Handles guide license management endpoints
 */

import { Router } from 'express';
import type { Response } from 'express';
import {
  authenticate,
  requireGuide,
  requireAdmin,
  asyncHandler,
  validateBody,
  validateParams,
  validateQuery,
} from '../middleware/index.js';
import { licenseService, guideService } from '../services/index.js';
import {
  createLicenseSchema,
  verifyLicenseSchema,
  licenseIdParamSchema,
  paginationSchema,
} from '../validators/schemas.js';
import type { AuthenticatedRequest } from '../types/index.js';
import { NotFoundError } from '../middleware/errors.js';

const router = Router();

/**
 * @swagger
 * /api/guides/me/licenses:
 *   post:
 *     summary: Upload a new license
 *     description: Create a new license for the authenticated guide. License will be in pending status until verified by admin.
 *     tags: [Licenses]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateLicenseInput'
 *     responses:
 *       201:
 *         description: License created successfully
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
  '/me/licenses',
  authenticate,
  requireGuide,
  validateBody(createLicenseSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guideId = await guideService.getGuideIdByUserId(req.user!.id);
    if (!guideId) {
      throw new NotFoundError('Guide profile not found. Create a profile first.');
    }

    const license = await licenseService.createLicense(guideId, req.body);
    res.status(201).json({
      success: true,
      data: license,
    });
  })
);

/**
 * @swagger
 * /api/guides/me/licenses:
 *   get:
 *     summary: List own licenses
 *     description: Retrieve all licenses belonging to the authenticated guide
 *     tags: [Licenses]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of licenses retrieved successfully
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
 *                     $ref: '#/components/schemas/License'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */
router.get(
  '/me/licenses',
  authenticate,
  requireGuide,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guideId = await guideService.getGuideIdByUserId(req.user!.id);
    if (!guideId) {
      throw new NotFoundError('Guide profile not found');
    }

    const licenses = await licenseService.getLicensesByGuideId(guideId);
    res.json({
      success: true,
      data: licenses,
    });
  })
);

/**
 * @swagger
 * /api/guides/me/licenses/{id}:
 *   get:
 *     summary: Get license details
 *     description: Retrieve details of a specific license belonging to the authenticated guide
 *     tags: [Licenses]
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
 *     responses:
 *       200:
 *         description: License details retrieved successfully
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
router.get(
  '/me/licenses/:id',
  authenticate,
  requireGuide,
  validateParams(licenseIdParamSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guideId = await guideService.getGuideIdByUserId(req.user!.id);
    if (!guideId) {
      throw new NotFoundError('Guide profile not found');
    }

    const license = await licenseService.getLicenseById(req.params.id);

    // Verify ownership
    if (license.guideId !== guideId) {
      throw new NotFoundError('License not found');
    }

    res.json({
      success: true,
      data: license,
    });
  })
);

/**
 * @swagger
 * /api/guides/me/licenses/{id}:
 *   delete:
 *     summary: Delete a license
 *     description: Delete a pending license. Only licenses in pending status can be deleted.
 *     tags: [Licenses]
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
 *     responses:
 *       204:
 *         description: License deleted successfully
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
  '/me/licenses/:id',
  authenticate,
  requireGuide,
  validateParams(licenseIdParamSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const guideId = await guideService.getGuideIdByUserId(req.user!.id);
    if (!guideId) {
      throw new NotFoundError('Guide profile not found');
    }

    await licenseService.deleteLicense(req.params.id, guideId);
    res.status(204).send();
  })
);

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
  '/admin/licenses/pending',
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
 * /api/licenses/{id}/verify:
 *   put:
 *     summary: Verify or reject a license
 *     description: Update license verification status (Admin only)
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
 *             $ref: '#/components/schemas/VerifyLicenseInput'
 *     responses:
 *       200:
 *         description: License verification updated successfully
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
router.put(
  '/:id/verify',
  authenticate,
  requireAdmin,
  validateParams(licenseIdParamSchema),
  validateBody(verifyLicenseSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const license = await licenseService.verifyLicense(
      req.params.id,
      req.body,
      req.user!.id
    );
    res.json({
      success: true,
      data: license,
    });
  })
);

export default router;
