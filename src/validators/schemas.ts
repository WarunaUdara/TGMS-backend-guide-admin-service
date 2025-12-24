/**
 * Zod validation schemas for Guide Service
 */

import { z } from 'zod';

// ========================
// Common Schemas
// ========================

export const uuidSchema = z.string().uuid('Invalid UUID format');

export const paginationSchema = z.object({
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

export const dateSchema = z
  .string()
  .refine((val) => !isNaN(Date.parse(val)), { message: 'Invalid date format' });

export const currencyCodeSchema = z
  .string()
  .length(3, 'Currency code must be 3 characters')
  .toUpperCase();

// ========================
// Guide Schemas
// ========================

export const createGuideSchema = z.object({
  title: z.string().max(200).optional(),
  bio: z.string().max(5000).optional(),
  languages: z.array(z.string().max(50)).max(20).optional(),
  perDayRate: z.number().positive().max(99999999.99).optional(),
  currencyCode: currencyCodeSchema.optional(),
  photos: z.array(z.string().url()).max(10).optional(),
});

export const updateGuideSchema = createGuideSchema.partial();

export const guideSearchSchema = z.object({
  countryCode: z.string().length(2).toUpperCase().optional(),
  regionCode: z.string().max(50).optional(),
  city: z.string().max(200).optional(),
  areaId: uuidSchema.optional(),
  minRate: z
    .string()
    .optional()
    .transform((val) => (val ? parseFloat(val) : undefined))
    .pipe(z.number().positive().optional()),
  maxRate: z
    .string()
    .optional()
    .transform((val) => (val ? parseFloat(val) : undefined))
    .pipe(z.number().positive().optional()),
  currencyCode: currencyCodeSchema.optional(),
  languages: z
    .string()
    .optional()
    .transform((val) => (val ? val.split(',').map((l) => l.trim()) : undefined)),
  verified: z
    .string()
    .optional()
    .transform((val) => (val === 'true' ? true : val === 'false' ? false : undefined)),
  available: z
    .string()
    .optional()
    .transform((val) => (val === 'true' ? true : val === 'false' ? false : undefined)),
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional(),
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
  sortBy: z.enum(['rating', 'rate', 'reviews', 'newest']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

export const guideIdParamSchema = z.object({
  id: uuidSchema,
});

// ========================
// License Schemas
// ========================

export const createLicenseSchema = z.object({
  licenseType: z.string().min(1).max(100),
  issuingRegionCode: z.string().max(50).optional(),
  licenseNumber: z.string().max(100).optional(),
  issueDate: dateSchema.optional(),
  expiryDate: dateSchema.optional(),
  docUrl: z.string().url('Invalid document URL'),
});

export const verifyLicenseSchema = z.object({
  status: z.enum(['VERIFIED', 'REJECTED']),
  adminNotes: z.string().max(1000).optional(),
});

export const licenseIdParamSchema = z.object({
  id: uuidSchema,
});

// ========================
// Area Schemas
// ========================

export const areaSearchSchema = z.object({
  countryCode: z.string().length(2).toUpperCase().optional(),
  regionCode: z.string().max(50).optional(),
  city: z.string().max(200).optional(),
  level: z.enum(['country', 'region', 'city']).optional(),
  query: z.string().max(200).optional(),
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

export const addGuideAreaSchema = z.object({
  areaId: uuidSchema,
  allowedScope: z.string().min(1).max(50),
});

export const areaIdParamSchema = z.object({
  areaId: uuidSchema,
});

// ========================
// Availability Schemas
// ========================

export const setAvailabilitySchema = z.object({
  date: dateSchema,
  status: z.enum(['AVAILABLE', 'UNAVAILABLE', 'HOLD']),
  reason: z.string().max(500).optional(),
});

export const bulkAvailabilitySchema = z
  .object({
    startDate: dateSchema,
    endDate: dateSchema,
    status: z.enum(['AVAILABLE', 'UNAVAILABLE', 'HOLD']),
    reason: z.string().max(500).optional(),
    excludeDates: z.array(dateSchema).max(366).optional(),
  })
  .refine((data) => new Date(data.startDate) <= new Date(data.endDate), {
    message: 'startDate must be before or equal to endDate',
    path: ['endDate'],
  })
  .refine(
    (data) => {
      const start = new Date(data.startDate);
      const end = new Date(data.endDate);
      const diffDays = Math.ceil(
        (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
      );
      return diffDays <= 365;
    },
    { message: 'Date range cannot exceed 365 days', path: ['endDate'] }
  );

export const availabilityQuerySchema = z
  .object({
    startDate: dateSchema,
    endDate: dateSchema,
  })
  .refine((data) => new Date(data.startDate) <= new Date(data.endDate), {
    message: 'startDate must be before or equal to endDate',
    path: ['endDate'],
  });

// ========================
// Featured Guides Schema
// ========================

export const featuredGuidesSchema = z.object({
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 6))
    .pipe(z.number().min(1).max(20)),
});

// ========================
// Statistics Schema
// ========================

export const statisticsQuerySchema = z.object({
  period: z.enum(['week', 'month', 'year', 'all']).optional().default('month'),
});

// ========================
// File Upload Schemas
// ========================

export const presignedUrlSchema = z.object({
  fileName: z.string().min(1).max(255),
  contentType: z.string().min(1).max(100),
  folder: z.enum(['licenses', 'photos']),
});

// ========================
// Type Exports
// ========================

export type CreateGuideInput = z.infer<typeof createGuideSchema>;
export type UpdateGuideInput = z.infer<typeof updateGuideSchema>;
export type GuideSearchQuery = z.infer<typeof guideSearchSchema>;
export type CreateLicenseInput = z.infer<typeof createLicenseSchema>;
export type VerifyLicenseInput = z.infer<typeof verifyLicenseSchema>;
export type AreaSearchQuery = z.infer<typeof areaSearchSchema>;
export type AddGuideAreaInput = z.infer<typeof addGuideAreaSchema>;
export type SetAvailabilityInput = z.infer<typeof setAvailabilitySchema>;
export type BulkAvailabilityInput = z.infer<typeof bulkAvailabilitySchema>;
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;
export type PresignedUrlInput = z.infer<typeof presignedUrlSchema>;
export type FeaturedGuidesQuery = z.infer<typeof featuredGuidesSchema>;
export type StatisticsQuery = z.infer<typeof statisticsQuerySchema>;
