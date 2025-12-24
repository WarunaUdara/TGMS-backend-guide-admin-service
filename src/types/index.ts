/**
 * Core type definitions for TGMS Guide Service
 */

import type { Request } from 'express';

// ========================
// User & Auth Types
// ========================

export enum UserRole {
  ADMIN = 'ADMIN',
  TOURIST = 'TOURIST',
  GUIDE = 'GUIDE',
}

export interface JwtPayload {
  sub: string; // email
  userId: string;
  roles: string[]; // ['ROLE_GUIDE', 'ROLE_ADMIN', etc.]
  iss: string;
  iat: number;
  exp: number;
  name?: string;
  email?: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  roles: UserRole[];
  name?: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

// ========================
// Guide Types
// ========================

export interface GuideProfile {
  id: string;
  userId: string;
  title: string | null;
  bio: string | null;
  languages: string[];
  perDayRate: number | null;
  currencyCode: string | null;
  profileCompleteScore: number;
  verified: boolean;
  photos: string[];
  createdAt: Date;
  lastActiveAt: Date | null;
}

export interface GuidePublicProfile extends Omit<GuideProfile, 'userId'> {
  user: {
    id: string;
    name: string;
  };
  areas: AreaSummary[];
  averageRating: number | null;
  reviewCount: number;
}

export interface CreateGuideInput {
  title?: string;
  bio?: string;
  languages?: string[];
  perDayRate?: number;
  currencyCode?: string;
  photos?: string[];
}

export interface UpdateGuideInput extends CreateGuideInput {}

export interface GuideSearchParams {
  countryCode?: string;
  regionCode?: string;
  city?: string;
  areaId?: string;
  minRate?: number;
  maxRate?: number;
  currencyCode?: string;
  languages?: string[];
  verified?: boolean;
  available?: boolean;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
  sortBy?: 'rating' | 'rate' | 'reviews' | 'newest';
  sortOrder?: 'asc' | 'desc';
}

// ========================
// License Types
// ========================

export enum LicenseStatus {
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
}

export interface License {
  id: string;
  guideId: string;
  licenseType: string;
  issuingRegionCode: string | null;
  licenseNumber: string | null;
  issueDate: Date | null;
  expiryDate: Date | null;
  status: LicenseStatus;
  adminNotes: string | null;
  docUrl: string;
  uploadedAt: Date;
  verifiedAt: Date | null;
}

export interface CreateLicenseInput {
  licenseType: string;
  issuingRegionCode?: string;
  licenseNumber?: string;
  issueDate?: string;
  expiryDate?: string;
  docUrl: string;
}

export interface VerifyLicenseInput {
  status: LicenseStatus.VERIFIED | LicenseStatus.REJECTED;
  adminNotes?: string;
}

// ========================
// Area Types
// ========================

export type AreaLevel = 'country' | 'region' | 'city';

export interface Area {
  id: string;
  countryCode: string;
  regionCode: string | null;
  city: string | null;
  canonicalName: string;
  level: AreaLevel;
  geometry: string | null;
}

export interface AreaSummary {
  id: string;
  canonicalName: string;
  level: AreaLevel;
  countryCode: string;
}

export interface AddGuideAreaInput {
  areaId: string;
  allowedScope: string;
}

export interface AreaSearchParams {
  countryCode?: string;
  regionCode?: string;
  city?: string;
  level?: AreaLevel;
  query?: string;
  page?: number;
  pageSize?: number;
}

// ========================
// Availability Types
// ========================

export enum AvailabilityStatus {
  AVAILABLE = 'AVAILABLE',
  UNAVAILABLE = 'UNAVAILABLE',
  HOLD = 'HOLD',
}

export interface AvailabilityBlock {
  id: string;
  guideId: string;
  date: Date;
  status: AvailabilityStatus;
  reason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SetAvailabilityInput {
  date: string;
  status: AvailabilityStatus;
  reason?: string;
}

export interface BulkAvailabilityInput {
  startDate: string;
  endDate: string;
  status: AvailabilityStatus;
  reason?: string;
  excludeDates?: string[];
}

export interface AvailabilityQuery {
  startDate: string;
  endDate: string;
}

// ========================
// API Response Types
// ========================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
}

export interface PaginatedResponse<T> {
  content: T[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export interface ErrorResponse {
  status: number;
  error: string;
  message: string;
  path: string;
  timestamp: string;
  validationErrors?: Record<string, string>;
}

// ========================
// Review Types (for guide context)
// ========================

export interface ReviewSummary {
  averageRating: number | null;
  totalReviews: number;
  ratingDistribution: Record<number, number>;
}

export interface GuideReview {
  id: string;
  bookingId: string;
  rating: number;
  body: string | null;
  createdAt: Date;
  customer: {
    id: string;
    name: string;
  };
}

// ========================
// File Upload Types
// ========================

export interface FileUploadResult {
  url: string;
  blobName: string;
  contentType: string;
  size: number;
}

export interface PresignedUrlResult {
  uploadUrl: string;
  blobUrl: string;
  expiresAt: Date;
}

// ========================
// Utility Types
// ========================

export type Nullable<T> = T | null;

export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

// ========================
// Statistics Types
// ========================

export interface GuideStatistics {
  overview: {
    totalBookings: number;
    completedBookings: number;
    cancelledBookings: number;
    pendingBookings: number;
    totalEarnings: number;
    currencyCode: string;
  };
  currentPeriod: {
    period: 'week' | 'month' | 'year' | 'all';
    bookings: number;
    earnings: number;
    avgBookingValue: number;
  };
  ratings: {
    averageRating: number | null;
    totalReviews: number;
    ratingDistribution: Record<number, number>;
    recentTrend: 'up' | 'down' | 'stable';
  };
  performance: {
    profileViews: number;
    profileViewsChange: number;
    responseRate: number;
    responseTime: string;
    bookingConversionRate: number;
  };
  topAreas: Array<{
    area: string;
    bookings: number;
    percentage: number;
  }>;
}

// ========================
// Admin Types
// ========================

export interface AdminGuideListParams {
  status?: 'all' | 'verified' | 'pending' | 'suspended';
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface AdminGuideProfile {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string | null;
  title: string | null;
  verified: boolean;
  profileCompleteScore: number;
  status: 'ACTIVE' | 'PENDING' | 'SUSPENDED';
  totalBookings: number;
  averageRating: number | null;
  totalReviews: number;
  licenses: Array<{
    id: string;
    licenseNumber: string | null;
    status: string;
    expiryDate: Date | null;
  }>;
  createdAt: Date;
  lastActiveAt: Date | null;
}

export interface GuidesSummary {
  totalGuides: number;
  verifiedGuides: number;
  pendingVerification: number;
  suspendedGuides: number;
}

export interface AdminGuideDetails extends Omit<AdminGuideProfile, 'licenses'> {
  bio: string | null;
  languages: string[];
  perDayRate: number | null;
  currencyCode: string | null;
  photos: string[];
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    createdAt: Date;
  };
  licenses: Array<{
    id: string;
    licenseType: string;
    licenseNumber: string | null;
    issuingRegionCode: string | null;
    issueDate: Date | null;
    expiryDate: Date | null;
    status: string;
    adminNotes: string | null;
    docUrl: string;
    uploadedAt: Date;
    verifiedAt: Date | null;
  }>;
  areas: Array<{
    id: string;
    canonicalName: string;
    level: string;
    countryCode: string;
    allowedScope: string;
  }>;
  adminNotes: string | null;
  verificationHistory: Array<{
    action: string;
    adminId: string;
    adminName: string;
    timestamp: Date;
    notes: string | null;
  }>;
  auditLog: Array<{
    action: string;
    timestamp: Date;
    changes: Record<string, unknown>;
  }>;
}

export interface VerifyGuideInput {
  notes?: string;
  verificationLevel?: 'FULL' | 'PARTIAL';
}

export interface SuspendGuideInput {
  reason: string;
  duration?: 'TEMPORARY' | 'PERMANENT';
  notifyGuide?: boolean;
}

export interface UnsuspendGuideInput {
  notes?: string;
}

export interface RejectLicenseInput {
  reason: string;
  allowResubmission?: boolean;
}
