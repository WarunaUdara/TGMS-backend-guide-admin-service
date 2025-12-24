/**
 * License Service
 * Business logic for guide license management
 */

import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logger.js';
import { NotFoundError, ForbiddenError } from '../middleware/errors.js';
import type { License, LicenseStatus, PaginatedResponse } from '../types/index.js';
import type { CreateLicenseInput, VerifyLicenseInput } from '../validators/schemas.js';

/**
 * Converts database license to License type
 */
function toLicense(license: {
  id: string;
  guide_id: string;
  license_type: string;
  issuing_region_code: string | null;
  license_number: string | null;
  issue_date: Date | null;
  expiry_date: Date | null;
  status: string;
  admin_notes: string | null;
  doc_url: string;
  uploaded_at: Date;
  verified_at: Date | null;
}): License {
  return {
    id: license.id,
    guideId: license.guide_id,
    licenseType: license.license_type,
    issuingRegionCode: license.issuing_region_code,
    licenseNumber: license.license_number,
    issueDate: license.issue_date,
    expiryDate: license.expiry_date,
    status: license.status as LicenseStatus,
    adminNotes: license.admin_notes,
    docUrl: license.doc_url,
    uploadedAt: license.uploaded_at,
    verifiedAt: license.verified_at,
  };
}

/**
 * Creates a new license for a guide
 */
export async function createLicense(
  guideId: string,
  input: CreateLicenseInput
): Promise<License> {
  // Verify guide exists
  const guide = await prisma.guides.findUnique({
    where: { id: guideId },
  });

  if (!guide) {
    throw new NotFoundError('Guide not found');
  }

  const license = await prisma.licenses.create({
    data: {
      guide_id: guideId,
      license_type: input.licenseType,
      issuing_region_code: input.issuingRegionCode,
      license_number: input.licenseNumber,
      issue_date: input.issueDate ? new Date(input.issueDate) : null,
      expiry_date: input.expiryDate ? new Date(input.expiryDate) : null,
      doc_url: input.docUrl,
      status: 'PENDING',
    },
  });

  logger.info('License created', { licenseId: license.id, guideId });

  return toLicense(license);
}

/**
 * Gets a license by ID
 */
export async function getLicenseById(licenseId: string): Promise<License> {
  const license = await prisma.licenses.findUnique({
    where: { id: licenseId },
  });

  if (!license) {
    throw new NotFoundError('License not found');
  }

  return toLicense(license);
}

/**
 * Gets all licenses for a guide
 */
export async function getLicensesByGuideId(guideId: string): Promise<License[]> {
  const licenses = await prisma.licenses.findMany({
    where: { guide_id: guideId },
    orderBy: { uploaded_at: 'desc' },
  });

  return licenses.map(toLicense);
}

/**
 * Deletes a license
 */
export async function deleteLicense(licenseId: string, guideId: string): Promise<void> {
  const license = await prisma.licenses.findUnique({
    where: { id: licenseId },
  });

  if (!license) {
    throw new NotFoundError('License not found');
  }

  if (license.guide_id !== guideId) {
    throw new ForbiddenError('You do not own this license');
  }

  // Only allow deletion of pending licenses
  if (license.status !== 'PENDING') {
    throw new ForbiddenError('Cannot delete a verified or rejected license');
  }

  await prisma.licenses.delete({
    where: { id: licenseId },
  });

  logger.info('License deleted', { licenseId, guideId });
}

/**
 * Admin: Verify or reject a license
 */
export async function verifyLicense(
  licenseId: string,
  input: VerifyLicenseInput,
  adminUserId: string
): Promise<License> {
  const license = await prisma.licenses.findUnique({
    where: { id: licenseId },
  });

  if (!license) {
    throw new NotFoundError('License not found');
  }

  const updated = await prisma.licenses.update({
    where: { id: licenseId },
    data: {
      status: input.status,
      admin_notes: input.adminNotes,
      verified_at: input.status === 'VERIFIED' ? new Date() : null,
    },
  });

  // If license is verified, update guide verification status
  if (input.status === 'VERIFIED') {
    const verifiedLicenses = await prisma.licenses.count({
      where: {
        guide_id: license.guide_id,
        status: 'VERIFIED',
      },
    });

    // Guide becomes verified if they have at least one verified license
    if (verifiedLicenses > 0) {
      await prisma.guides.update({
        where: { id: license.guide_id },
        data: { verified: true },
      });
    }
  }

  logger.info('License verified', {
    licenseId,
    status: input.status,
    adminUserId,
  });

  return toLicense(updated);
}

/**
 * Admin: Get all pending licenses
 */
export async function getPendingLicenses(
  page: number = 0,
  pageSize: number = 20
): Promise<PaginatedResponse<License & { guideName: string }>> {
  const where = { status: 'PENDING' as const };

  const [totalElements, licenses] = await Promise.all([
    prisma.licenses.count({ where }),
    prisma.licenses.findMany({
      where,
      include: {
        guide: {
          include: {
            user: {
              select: { name: true },
            },
          },
        },
      },
      orderBy: { uploaded_at: 'asc' }, // FIFO
      skip: page * pageSize,
      take: pageSize,
    }),
  ]);

  const totalPages = Math.ceil(totalElements / pageSize);

  return {
    content: licenses.map((l) => ({
      ...toLicense(l),
      guideName: l.guide.user.name,
    })),
    pageNumber: page,
    pageSize,
    totalElements,
    totalPages,
    first: page === 0,
    last: page >= totalPages - 1,
    empty: licenses.length === 0,
  };
}

/**
 * Checks and updates expired licenses
 * Should be run periodically as a scheduled job
 */
export async function checkExpiredLicenses(): Promise<number> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const result = await prisma.licenses.updateMany({
    where: {
      status: 'VERIFIED',
      expiry_date: { lt: today },
    },
    data: {
      status: 'EXPIRED',
    },
  });

  if (result.count > 0) {
    logger.info(`Marked ${result.count} licenses as expired`);

    // Update guide verification status for guides with only expired licenses
    const affectedGuides = await prisma.guides.findMany({
      where: {
        verified: true,
        licenses: {
          every: {
            status: { in: ['EXPIRED', 'REJECTED', 'PENDING'] },
          },
        },
      },
      select: { id: true },
    });

    if (affectedGuides.length > 0) {
      await prisma.guides.updateMany({
        where: {
          id: { in: affectedGuides.map((g) => g.id) },
        },
        data: { verified: false },
      });

      logger.info(`Unverified ${affectedGuides.length} guides due to expired licenses`);
    }
  }

  return result.count;
}

/**
 * Admin: Reject a license
 */
export async function rejectLicense(
  licenseId: string,
  reason: string,
  adminUserId: string
): Promise<License> {
  const license = await prisma.licenses.findUnique({
    where: { id: licenseId },
  });

  if (!license) {
    throw new NotFoundError('License not found');
  }

  if (license.status !== 'PENDING') {
    throw new ForbiddenError('Can only reject pending licenses');
  }

  const updated = await prisma.licenses.update({
    where: { id: licenseId },
    data: {
      status: 'REJECTED',
      admin_notes: reason,
      verified_at: null,
    },
  });

  // Log audit event
  await prisma.audit_log.create({
    data: {
      actor_user_id: adminUserId,
      action: 'LICENSE_REJECTED',
      resource_type: 'License',
      resource_id: licenseId,
      after_state: { status: 'REJECTED', reason },
    },
  });

  logger.info('License rejected', {
    licenseId,
    reason,
    adminUserId,
  });

  return toLicense(updated);
}
