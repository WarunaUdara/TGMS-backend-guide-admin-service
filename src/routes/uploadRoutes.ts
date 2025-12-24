/**
 * Upload Routes
 * Handles file upload and presigned URL generation
 */

import { Router } from 'express';
import type { Response } from 'express';
import {
  authenticate,
  requireGuide,
  asyncHandler,
  validateBody,
} from '../middleware/index.js';
import { generateUploadUrl, validateFile } from '../lib/storage.js';
import { presignedUrlSchema } from '../validators/schemas.js';
import type { AuthenticatedRequest } from '../types/index.js';
import { BadRequestError } from '../middleware/errors.js';

const router = Router();

/**
 * @swagger
 * /api/uploads/presigned-url:
 *   post:
 *     summary: Generate a presigned URL for direct client upload
 *     description: |
 *       Generate a presigned URL that allows the client to upload files directly to cloud storage.
 *       The URL is valid for 15 minutes and can be used to upload images for profiles or license documents.
 *     tags: [Uploads]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/PresignedUrlInput'
 *     responses:
 *       200:
 *         description: Presigned URL generated successfully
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
 *                     uploadUrl:
 *                       type: string
 *                       format: uri
 *                       description: Presigned URL to upload the file
 *                       example: "https://storage.example.com/upload?sig=..."
 *                     fileUrl:
 *                       type: string
 *                       format: uri
 *                       description: Public URL where the file will be accessible after upload
 *                       example: "https://storage.example.com/photos/abc123.jpg"
 *                     expiresAt:
 *                       type: string
 *                       format: date-time
 *                       description: When the presigned URL expires
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 */
router.post(
  '/presigned-url',
  authenticate,
  requireGuide,
  validateBody(presignedUrlSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const { fileName, contentType, folder } = req.body;

    // Validate file type
    const category = folder === 'licenses' ? 'license' : 'photo';
    const validation = validateFile(contentType, 0, category);

    if (!validation.valid) {
      throw new BadRequestError(validation.error!);
    }

    const result = await generateUploadUrl(
      fileName,
      contentType,
      folder,
      req.user!.id,
      15 // 15 minutes expiry
    );

    res.json({
      success: true,
      data: result,
    });
  })
);

export default router;
