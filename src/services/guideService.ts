/**
 * Guide Service
 * Business logic for guide profile management
 */

import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logger.js';
import { NotFoundError, ConflictError, BadRequestError } from '../middleware/errors.js';
import type {
  GuideProfile,
  GuidePublicProfile,
  PaginatedResponse,
  ReviewSummary,
  GuideStatistics,
  AdminGuideListParams,
  AdminGuideProfile,
  AdminGuideDetails,
  GuidesSummary,
} from '../types/index.js';
import type {
  CreateGuideInput,
  UpdateGuideInput,
  GuideSearchQuery,
} from '../validators/schemas.js';

/**
 * Converts database guide to GuideProfile
 */
function toGuideProfile(guide: Prisma.guidesGetPayload<{}>): GuideProfile {
  return {
    id: guide.id,
    userId: guide.user_id,
    title: guide.title,
    bio: guide.bio,
    languages: guide.languages ? JSON.parse(guide.languages) : [],
    perDayRate: guide.per_day_rate ? Number(guide.per_day_rate) : null,
    currencyCode: guide.currency_code,
    profileCompleteScore: guide.profile_complete_score,
    verified: guide.verified,
    photos: guide.photos ? JSON.parse(guide.photos) : [],
    createdAt: guide.created_at,
    lastActiveAt: guide.last_active_at,
  };
}

/**
 * Calculates profile completeness score
 */
function calculateProfileScore(guide: {
  title?: string | null;
  bio?: string | null;
  languages?: string[] | null;
  perDayRate?: number | null;
  photos?: string[] | null;
}): number {
  let score = 0;
  const weights = {
    title: 15,
    bio: 25,
    languages: 20,
    perDayRate: 20,
    photos: 20,
  };

  if (guide.title && guide.title.length >= 10) score += weights.title;
  if (guide.bio && guide.bio.length >= 50) score += weights.bio;
  if (guide.languages && guide.languages.length > 0) score += weights.languages;
  if (guide.perDayRate && guide.perDayRate > 0) score += weights.perDayRate;
  if (guide.photos && guide.photos.length > 0) score += weights.photos;

  return Math.min(score, 100);
}

/**
 * Creates a new guide profile for a user
 */
export async function createGuide(
  userId: string,
  input: CreateGuideInput
): Promise<GuideProfile> {
  // Check if user already has a guide profile
  const existing = await prisma.guides.findFirst({
    where: { user_id: userId },
  });

  if (existing) {
    throw new ConflictError('User already has a guide profile');
  }

  // Verify user exists and has GUIDE role
  const user = await prisma.users.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new NotFoundError('User not found');
  }

  if (user.role !== 'GUIDE') {
    throw new BadRequestError('User must have GUIDE role to create a profile');
  }

  const profileScore = calculateProfileScore({
    title: input.title,
    bio: input.bio,
    languages: input.languages,
    perDayRate: input.perDayRate,
    photos: input.photos,
  });

  const guide = await prisma.guides.create({
    data: {
      user_id: userId,
      title: input.title,
      bio: input.bio,
      languages: input.languages ? JSON.stringify(input.languages) : null,
      per_day_rate: input.perDayRate,
      currency_code: input.currencyCode,
      profile_complete_score: profileScore,
      photos: input.photos ? JSON.stringify(input.photos) : null,
      last_active_at: new Date(),
    },
  });

  logger.info('Guide profile created', { guideId: guide.id, userId });

  return toGuideProfile(guide);
}

/**
 * Gets guide profile by user ID
 */
export async function getGuideByUserId(userId: string): Promise<GuideProfile> {
  const guide = await prisma.guides.findFirst({
    where: { user_id: userId },
  });

  if (!guide) {
    throw new NotFoundError('Guide profile not found');
  }

  // Update last active
  await prisma.guides.update({
    where: { id: guide.id },
    data: { last_active_at: new Date() },
  });

  return toGuideProfile(guide);
}

/**
 * Gets guide profile by guide ID
 */
export async function getGuideById(guideId: string): Promise<GuideProfile> {
  const guide = await prisma.guides.findUnique({
    where: { id: guideId },
  });

  if (!guide) {
    throw new NotFoundError('Guide not found');
  }

  return toGuideProfile(guide);
}

/**
 * Gets public guide profile with user info, areas, and review stats
 */
export async function getGuidePublicProfile(
  guideId: string
): Promise<GuidePublicProfile> {
  const guide = await prisma.guides.findUnique({
    where: { id: guideId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
        },
      },
      guide_areas: {
        include: {
          area: {
            select: {
              id: true,
              canonical_name: true,
              level: true,
              country_code: true,
            },
          },
        },
      },
      reviews: {
        where: {
          moderated_status: 'APPROVED',
        },
        select: {
          rating: true,
        },
      },
    },
  });

  if (!guide) {
    throw new NotFoundError('Guide not found');
  }

  // Calculate average rating
  const ratings = guide.reviews.map((r) => r.rating);
  const averageRating =
    ratings.length > 0 ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;

  const profile = toGuideProfile(guide);

  return {
    id: profile.id,
    title: profile.title,
    bio: profile.bio,
    languages: profile.languages,
    perDayRate: profile.perDayRate,
    currencyCode: profile.currencyCode,
    profileCompleteScore: profile.profileCompleteScore,
    verified: profile.verified,
    photos: profile.photos,
    createdAt: profile.createdAt,
    lastActiveAt: profile.lastActiveAt,
    user: {
      id: guide.user.id,
      name: guide.user.name,
    },
    areas: guide.guide_areas.map((ga) => ({
      id: ga.area.id,
      canonicalName: ga.area.canonical_name,
      level: ga.area.level as 'country' | 'region' | 'city',
      countryCode: ga.area.country_code,
    })),
    averageRating: averageRating ? Math.round(averageRating * 10) / 10 : null,
    reviewCount: ratings.length,
  };
}

/**
 * Updates guide profile
 */
export async function updateGuide(
  userId: string,
  input: UpdateGuideInput
): Promise<GuideProfile> {
  const guide = await prisma.guides.findFirst({
    where: { user_id: userId },
  });

  if (!guide) {
    throw new NotFoundError('Guide profile not found');
  }

  // Merge existing data with updates for score calculation
  const currentLanguages = guide.languages ? JSON.parse(guide.languages) : [];
  const currentPhotos = guide.photos ? JSON.parse(guide.photos) : [];

  const profileScore = calculateProfileScore({
    title: input.title ?? guide.title,
    bio: input.bio ?? guide.bio,
    languages: input.languages ?? currentLanguages,
    perDayRate:
      input.perDayRate ?? (guide.per_day_rate ? Number(guide.per_day_rate) : null),
    photos: input.photos ?? currentPhotos,
  });

  const updated = await prisma.guides.update({
    where: { id: guide.id },
    data: {
      title: input.title,
      bio: input.bio,
      languages: input.languages ? JSON.stringify(input.languages) : undefined,
      per_day_rate: input.perDayRate,
      currency_code: input.currencyCode,
      photos: input.photos ? JSON.stringify(input.photos) : undefined,
      profile_complete_score: profileScore,
      last_active_at: new Date(),
    },
  });

  logger.info('Guide profile updated', { guideId: guide.id, userId });

  return toGuideProfile(updated);
}

/**
 * Deactivates (soft deletes) a guide profile
 */
export async function deactivateGuide(userId: string): Promise<void> {
  const guide = await prisma.guides.findFirst({
    where: { user_id: userId },
  });

  if (!guide) {
    throw new NotFoundError('Guide profile not found');
  }

  // Check for active bookings
  const activeBookings = await prisma.bookings.count({
    where: {
      guide_id: guide.id,
      status: {
        in: ['PENDING', 'CONFIRMED'],
      },
    },
  });

  if (activeBookings > 0) {
    throw new BadRequestError(
      `Cannot deactivate guide with ${activeBookings} active booking(s)`
    );
  }

  // Set all availability to UNAVAILABLE
  await prisma.availability_blocks.updateMany({
    where: { guide_id: guide.id },
    data: { status: 'UNAVAILABLE', reason: 'Profile deactivated' },
  });

  // Note: We don't actually delete the guide to preserve booking/review history
  // Instead, we mark them as unverified and clear their profile
  await prisma.guides.update({
    where: { id: guide.id },
    data: {
      verified: false,
      profile_complete_score: 0,
      last_active_at: new Date(),
    },
  });

  logger.info('Guide profile deactivated', { guideId: guide.id, userId });
}

/**
 * Searches and lists guides with filtering and pagination
 */
export async function searchGuides(
  query: GuideSearchQuery
): Promise<PaginatedResponse<GuidePublicProfile>> {
  const {
    countryCode,
    regionCode,
    city,
    areaId,
    minRate,
    maxRate,
    currencyCode,
    languages,
    verified,
    available,
    startDate,
    endDate,
    page = 0,
    pageSize = 20,
    sortBy = 'newest',
    sortOrder = 'desc',
  } = query;

  // Build where clause
  const where: Prisma.guidesWhereInput = {
    profile_complete_score: { gte: 20 }, // Only show profiles with some completion
  };

  // Filter by verification status
  if (verified !== undefined) {
    where.verified = verified;
  }

  // Filter by rate range
  if (minRate !== undefined || maxRate !== undefined) {
    where.per_day_rate = {};
    if (minRate !== undefined) where.per_day_rate.gte = minRate;
    if (maxRate !== undefined) where.per_day_rate.lte = maxRate;
  }

  // Filter by currency
  if (currencyCode) {
    where.currency_code = currencyCode;
  }

  // Filter by languages (contains any of the specified languages)
  if (languages && languages.length > 0) {
    where.OR = languages.map((lang) => ({
      languages: { contains: lang },
    }));
  }

  // Filter by area
  if (areaId || countryCode || regionCode || city) {
    where.guide_areas = {
      some: {
        area: {
          ...(areaId && { id: areaId }),
          ...(countryCode && { country_code: countryCode }),
          ...(regionCode && { region_code: regionCode }),
          ...(city && { city: { contains: city, mode: 'insensitive' } }),
        },
      },
    };
  }

  // Filter by availability
  if (available && startDate && endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);

    // Find guides who are available for the entire date range
    where.availability_blocks = {
      some: {
        date: { gte: start, lte: end },
        status: 'AVAILABLE',
      },
    };

    // Exclude guides with confirmed bookings overlapping the date range
    where.NOT = {
      bookings: {
        some: {
          status: { in: ['PENDING', 'CONFIRMED'] },
          start_date: { lte: end },
          end_date: { gte: start },
        },
      },
    };
  }

  // Build order by
  let orderBy: Prisma.guidesOrderByWithRelationInput = {};
  switch (sortBy) {
    case 'rate':
      orderBy = { per_day_rate: sortOrder };
      break;
    case 'newest':
      orderBy = { created_at: sortOrder };
      break;
    // For 'rating' and 'reviews', we'll sort in memory after fetching
    default:
      orderBy = { created_at: 'desc' };
  }

  // Execute count and find in parallel
  const [totalElements, guides] = await Promise.all([
    prisma.guides.count({ where }),
    prisma.guides.findMany({
      where,
      include: {
        user: {
          select: { id: true, name: true },
        },
        guide_areas: {
          include: {
            area: {
              select: {
                id: true,
                canonical_name: true,
                level: true,
                country_code: true,
              },
            },
          },
        },
        reviews: {
          where: { moderated_status: 'APPROVED' },
          select: { rating: true },
        },
      },
      orderBy,
      skip: page * pageSize,
      take: pageSize,
    }),
  ]);

  // Transform to public profiles
  let results: GuidePublicProfile[] = guides.map((guide) => {
    const ratings = guide.reviews.map((r) => r.rating);
    const avgRating =
      ratings.length > 0 ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;

    const profile = toGuideProfile(guide);

    return {
      id: profile.id,
      title: profile.title,
      bio: profile.bio,
      languages: profile.languages,
      perDayRate: profile.perDayRate,
      currencyCode: profile.currencyCode,
      profileCompleteScore: profile.profileCompleteScore,
      verified: profile.verified,
      photos: profile.photos,
      createdAt: profile.createdAt,
      lastActiveAt: profile.lastActiveAt,
      user: {
        id: guide.user.id,
        name: guide.user.name,
      },
      areas: guide.guide_areas.map((ga) => ({
        id: ga.area.id,
        canonicalName: ga.area.canonical_name,
        level: ga.area.level as 'country' | 'region' | 'city',
        countryCode: ga.area.country_code,
      })),
      averageRating: avgRating ? Math.round(avgRating * 10) / 10 : null,
      reviewCount: ratings.length,
    };
  });

  // Sort by rating or reviews if requested
  if (sortBy === 'rating') {
    results.sort((a, b) => {
      const aRating = a.averageRating ?? 0;
      const bRating = b.averageRating ?? 0;
      return sortOrder === 'asc' ? aRating - bRating : bRating - aRating;
    });
  } else if (sortBy === 'reviews') {
    results.sort((a, b) => {
      return sortOrder === 'asc'
        ? a.reviewCount - b.reviewCount
        : b.reviewCount - a.reviewCount;
    });
  }

  const totalPages = Math.ceil(totalElements / pageSize);

  return {
    content: results,
    pageNumber: page,
    pageSize,
    totalElements,
    totalPages,
    first: page === 0,
    last: page >= totalPages - 1,
    empty: results.length === 0,
  };
}

/**
 * Gets review summary for a guide
 */
export async function getGuideReviewSummary(guideId: string): Promise<ReviewSummary> {
  const reviews = await prisma.reviews.findMany({
    where: {
      guide_id: guideId,
      moderated_status: 'APPROVED',
    },
    select: { rating: true },
  });

  const totalReviews = reviews.length;

  if (totalReviews === 0) {
    return {
      averageRating: null,
      totalReviews: 0,
      ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    };
  }

  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  reviews.forEach((r) => {
    distribution[r.rating]++;
  });

  return {
    averageRating: Math.round((sum / totalReviews) * 10) / 10,
    totalReviews,
    ratingDistribution: distribution,
  };
}

/**
 * Gets guide ID by user ID
 */
export async function getGuideIdByUserId(userId: string): Promise<string | null> {
  const guide = await prisma.guides.findFirst({
    where: { user_id: userId },
    select: { id: true },
  });

  return guide?.id ?? null;
}

/**
 * Checks if guide exists
 */
export async function guideExists(guideId: string): Promise<boolean> {
  const count = await prisma.guides.count({
    where: { id: guideId },
  });
  return count > 0;
}

/**
 * Gets featured guides based on rating, reviews, and verification status
 */
export async function getFeaturedGuides(
  limit: number = 6
): Promise<GuidePublicProfile[]> {
  // Get verified guides with highest profile scores and recent activity
  const guides = await prisma.guides.findMany({
    where: {
      verified: true,
      profile_complete_score: { gte: 70 },
    },
    include: {
      user: {
        select: { id: true, name: true },
      },
      guide_areas: {
        include: {
          area: {
            select: {
              id: true,
              canonical_name: true,
              level: true,
              country_code: true,
            },
          },
        },
      },
      reviews: {
        where: { moderated_status: 'APPROVED' },
        select: { rating: true },
      },
    },
    orderBy: [{ profile_complete_score: 'desc' }, { last_active_at: 'desc' }],
    take: limit * 2, // Get more to filter by rating
  });

  // Transform and sort by rating
  const results: GuidePublicProfile[] = guides.map((guide) => {
    const ratings = guide.reviews.map((r) => r.rating);
    const avgRating =
      ratings.length > 0 ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;

    const profile = toGuideProfile(guide);

    return {
      id: profile.id,
      title: profile.title,
      bio: profile.bio,
      languages: profile.languages,
      perDayRate: profile.perDayRate,
      currencyCode: profile.currencyCode,
      profileCompleteScore: profile.profileCompleteScore,
      verified: profile.verified,
      photos: profile.photos,
      createdAt: profile.createdAt,
      lastActiveAt: profile.lastActiveAt,
      user: {
        id: guide.user.id,
        name: guide.user.name,
      },
      areas: guide.guide_areas.map((ga) => ({
        id: ga.area.id,
        canonicalName: ga.area.canonical_name,
        level: ga.area.level as 'country' | 'region' | 'city',
        countryCode: ga.area.country_code,
      })),
      averageRating: avgRating ? Math.round(avgRating * 10) / 10 : null,
      reviewCount: ratings.length,
    };
  });

  // Sort by rating (prioritize guides with higher ratings)
  results.sort((a, b) => {
    // First by rating
    const ratingA = a.averageRating ?? 0;
    const ratingB = b.averageRating ?? 0;
    if (ratingB !== ratingA) return ratingB - ratingA;

    // Then by review count
    return b.reviewCount - a.reviewCount;
  });

  return results.slice(0, limit);
}

/**
 * Gets guide statistics for the authenticated guide
 */
export async function getGuideStatistics(
  guideId: string,
  period: 'week' | 'month' | 'year' | 'all' = 'month'
): Promise<GuideStatistics> {
  // Calculate period start date
  const now = new Date();
  let periodStart: Date;

  switch (period) {
    case 'week':
      periodStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case 'month':
      periodStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    case 'year':
      periodStart = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      break;
    case 'all':
      periodStart = new Date(0);
      break;
  }

  // Get all bookings for this guide
  const allBookings = await prisma.bookings.findMany({
    where: { guide_id: guideId },
    select: {
      id: true,
      status: true,
      estimated_charge: true,
      currency_code: true,
      created_at: true,
      area: {
        select: {
          canonical_name: true,
        },
      },
    },
  });

  // Calculate overview stats
  const overview = {
    totalBookings: allBookings.length,
    completedBookings: allBookings.filter((b) => b.status === 'COMPLETED').length,
    cancelledBookings: allBookings.filter((b) => b.status === 'CANCELLED').length,
    pendingBookings: allBookings.filter((b) => b.status === 'PENDING').length,
    totalEarnings: allBookings
      .filter((b) => b.status === 'COMPLETED')
      .reduce((sum, b) => sum + Number(b.estimated_charge || 0), 0),
    currencyCode: allBookings[0]?.currency_code || 'LKR',
  };

  // Calculate period stats
  const periodBookings = allBookings.filter((b) => new Date(b.created_at) >= periodStart);

  const currentPeriod = {
    period,
    bookings: periodBookings.length,
    earnings: periodBookings
      .filter((b) => b.status === 'COMPLETED')
      .reduce((sum, b) => sum + Number(b.estimated_charge || 0), 0),
    avgBookingValue: 0,
  };

  if (currentPeriod.bookings > 0) {
    currentPeriod.avgBookingValue = currentPeriod.earnings / currentPeriod.bookings;
  }

  // Get ratings
  const reviews = await prisma.reviews.findMany({
    where: {
      guide_id: guideId,
      moderated_status: 'APPROVED',
    },
    select: { rating: true, created_at: true },
    orderBy: { created_at: 'desc' },
  });

  const ratingDistribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  reviews.forEach((r) => {
    ratingDistribution[r.rating]++;
  });

  const avgRating =
    reviews.length > 0
      ? Math.round(
          (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10
        ) / 10
      : null;

  const ratings = {
    averageRating: avgRating,
    totalReviews: reviews.length,
    ratingDistribution,
    recentTrend: 'stable' as const, // Could calculate actual trend
  };

  // Calculate top areas
  const areaCounts: Record<string, number> = {};
  allBookings
    .filter((b) => b.status === 'COMPLETED')
    .forEach((b) => {
      const area = b.area.canonical_name;
      areaCounts[area] = (areaCounts[area] || 0) + 1;
    });

  const topAreas = Object.entries(areaCounts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([area, bookings]) => ({
      area,
      bookings,
      percentage: Math.round((bookings / overview.completedBookings) * 100),
    }));

  return {
    overview,
    currentPeriod,
    ratings,
    performance: {
      profileViews: 0, // Would need analytics tracking
      profileViewsChange: 0,
      responseRate: 98, // Placeholder
      responseTime: '45 minutes', // Placeholder
      bookingConversionRate:
        overview.totalBookings > 0
          ? Math.round((overview.completedBookings / overview.totalBookings) * 100)
          : 0,
    },
    topAreas,
  };
}

/**
 * Admin: Get all guides with filtering
 */
export async function getAllGuides(
  params: AdminGuideListParams
): Promise<PaginatedResponse<AdminGuideProfile>> {
  const { status, search, page = 0, pageSize = 20 } = params;

  const where: Prisma.guidesWhereInput = {};

  // Filter by status
  if (status === 'verified') {
    where.verified = true;
  } else if (status === 'pending') {
    where.verified = false;
    where.profile_complete_score = { gte: 20 };
  } else if (status === 'suspended') {
    // For suspended, we'd need a suspended field - using verified = false as proxy
    where.verified = false;
    where.profile_complete_score = 0;
  }

  // Search by name or email
  if (search) {
    where.user = {
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ],
    };
  }

  const [totalElements, guides] = await Promise.all([
    prisma.guides.count({ where }),
    prisma.guides.findMany({
      where,
      include: {
        user: {
          select: { id: true, name: true, email: true, phone: true },
        },
        licenses: {
          select: {
            id: true,
            license_number: true,
            status: true,
            expiry_date: true,
          },
        },
        reviews: {
          where: { moderated_status: 'APPROVED' },
          select: { rating: true },
        },
        _count: {
          select: { bookings: true },
        },
      },
      orderBy: { created_at: 'desc' },
      skip: page * pageSize,
      take: pageSize,
    }),
  ]);

  const content: AdminGuideProfile[] = guides.map((guide) => {
    const ratings = guide.reviews.map((r) => r.rating);
    const avgRating =
      ratings.length > 0
        ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
        : null;

    return {
      id: guide.id,
      userId: guide.user_id,
      name: guide.user.name,
      email: guide.user.email,
      phone: guide.user.phone,
      title: guide.title,
      verified: guide.verified,
      profileCompleteScore: guide.profile_complete_score,
      status: guide.verified ? 'ACTIVE' : 'PENDING',
      totalBookings: guide._count.bookings,
      averageRating: avgRating,
      totalReviews: ratings.length,
      licenses: guide.licenses.map((l) => ({
        id: l.id,
        licenseNumber: l.license_number,
        status: l.status,
        expiryDate: l.expiry_date,
      })),
      createdAt: guide.created_at,
      lastActiveAt: guide.last_active_at,
    };
  });

  // Get summary counts
  const [totalGuides, verifiedGuides, pendingVerification] = await Promise.all([
    prisma.guides.count(),
    prisma.guides.count({ where: { verified: true } }),
    prisma.guides.count({
      where: { verified: false, profile_complete_score: { gte: 20 } },
    }),
  ]);

  const totalPages = Math.ceil(totalElements / pageSize);

  return {
    content,
    pageNumber: page,
    pageSize,
    totalElements,
    totalPages,
    first: page === 0,
    last: page >= totalPages - 1,
    empty: content.length === 0,
    summary: {
      totalGuides,
      verifiedGuides,
      pendingVerification,
      suspendedGuides: 0, // Would need suspended field
    },
  } as PaginatedResponse<AdminGuideProfile> & { summary: GuidesSummary };
}

/**
 * Admin: Get detailed guide info
 */
export async function getGuideAdminDetails(guideId: string): Promise<AdminGuideDetails> {
  const guide = await prisma.guides.findUnique({
    where: { id: guideId },
    include: {
      user: {
        select: { id: true, name: true, email: true, phone: true, created_at: true },
      },
      licenses: true,
      guide_areas: {
        include: {
          area: true,
        },
      },
      reviews: {
        where: { moderated_status: 'APPROVED' },
        select: { rating: true },
        take: 100,
      },
      _count: {
        select: {
          bookings: true,
          reviews: true,
        },
      },
    },
  });

  if (!guide) {
    throw new NotFoundError('Guide not found');
  }

  const ratings = guide.reviews.map((r) => r.rating);
  const avgRating =
    ratings.length > 0
      ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
      : null;

  return {
    id: guide.id,
    userId: guide.user_id,
    name: guide.user.name,
    email: guide.user.email,
    phone: guide.user.phone,
    user: {
      id: guide.user.id,
      name: guide.user.name,
      email: guide.user.email,
      phone: guide.user.phone,
      createdAt: guide.user.created_at,
    },
    title: guide.title,
    bio: guide.bio,
    languages: guide.languages ? JSON.parse(guide.languages) : [],
    perDayRate: guide.per_day_rate ? Number(guide.per_day_rate) : null,
    currencyCode: guide.currency_code,
    profileCompleteScore: guide.profile_complete_score,
    verified: guide.verified,
    photos: guide.photos ? JSON.parse(guide.photos) : [],
    createdAt: guide.created_at,
    lastActiveAt: guide.last_active_at,
    status: guide.verified ? 'ACTIVE' : 'PENDING',
    totalBookings: guide._count.bookings,
    totalReviews: guide._count.reviews,
    averageRating: avgRating,
    licenses: guide.licenses.map((l) => ({
      id: l.id,
      licenseType: l.license_type,
      licenseNumber: l.license_number,
      issuingRegionCode: l.issuing_region_code,
      issueDate: l.issue_date,
      expiryDate: l.expiry_date,
      status: l.status,
      adminNotes: l.admin_notes,
      docUrl: l.doc_url,
      uploadedAt: l.uploaded_at,
      verifiedAt: l.verified_at,
    })),
    areas: guide.guide_areas.map((ga) => ({
      id: ga.area.id,
      canonicalName: ga.area.canonical_name,
      level: ga.area.level as 'country' | 'region' | 'city',
      countryCode: ga.area.country_code,
      allowedScope: ga.allowed_scope,
    })),
    adminNotes: null, // Would need admin_notes field on guides table
    verificationHistory: [], // Would need audit log integration
    auditLog: [], // Would need audit log integration
  };
}

/**
 * Admin: Verify a guide
 */
export async function verifyGuide(
  guideId: string,
  notes: string | undefined,
  adminUserId: string
): Promise<{
  guideId: string;
  verified: boolean;
  verifiedAt: Date;
  verifiedBy: string;
  notes?: string;
}> {
  const guide = await prisma.guides.findUnique({
    where: { id: guideId },
  });

  if (!guide) {
    throw new NotFoundError('Guide not found');
  }

  await prisma.guides.update({
    where: { id: guideId },
    data: {
      verified: true,
      last_active_at: new Date(),
    },
  });

  // Log audit event
  await prisma.audit_log.create({
    data: {
      actor_user_id: adminUserId,
      action: 'GUIDE_VERIFIED',
      resource_type: 'Guide',
      resource_id: guideId,
      after_state: { verified: true, notes },
    },
  });

  logger.info('Guide verified', { guideId, adminUserId, notes });

  return {
    guideId,
    verified: true,
    verifiedAt: new Date(),
    verifiedBy: adminUserId,
    notes,
  };
}

/**
 * Admin: Suspend a guide
 */
export async function suspendGuide(
  guideId: string,
  reason: string,
  adminUserId: string
): Promise<{
  guideId: string;
  status: string;
  suspendedAt: Date;
  suspendedBy: string;
  reason: string;
}> {
  const guide = await prisma.guides.findUnique({
    where: { id: guideId },
  });

  if (!guide) {
    throw new NotFoundError('Guide not found');
  }

  // Mark as unverified and set profile score to 0 (acting as suspended)
  await prisma.guides.update({
    where: { id: guideId },
    data: {
      verified: false,
      profile_complete_score: 0,
    },
  });

  // Mark all availability as unavailable
  await prisma.availability_blocks.updateMany({
    where: { guide_id: guideId },
    data: {
      status: 'UNAVAILABLE',
      reason: 'Account suspended',
    },
  });

  // Log audit event
  await prisma.audit_log.create({
    data: {
      actor_user_id: adminUserId,
      action: 'GUIDE_SUSPENDED',
      resource_type: 'Guide',
      resource_id: guideId,
      before_state: { verified: guide.verified },
      after_state: { verified: false, suspended: true, reason },
    },
  });

  logger.info('Guide suspended', { guideId, adminUserId, reason });

  return {
    guideId,
    status: 'SUSPENDED',
    suspendedAt: new Date(),
    suspendedBy: adminUserId,
    reason,
  };
}

/**
 * Admin: Unsuspend a guide
 */
export async function unsuspendGuide(
  guideId: string,
  notes: string | undefined,
  adminUserId: string
): Promise<{
  guideId: string;
  status: string;
  unsuspendedAt: Date;
  unsuspendedBy: string;
  notes?: string;
}> {
  const guide = await prisma.guides.findUnique({
    where: { id: guideId },
  });

  if (!guide) {
    throw new NotFoundError('Guide not found');
  }

  // Restore guide (calculate proper profile score)
  const profileScore = calculateProfileScore({
    title: guide.title,
    bio: guide.bio,
    languages: guide.languages ? JSON.parse(guide.languages) : [],
    perDayRate: guide.per_day_rate ? Number(guide.per_day_rate) : null,
    photos: guide.photos ? JSON.parse(guide.photos) : [],
  });

  await prisma.guides.update({
    where: { id: guideId },
    data: {
      profile_complete_score: profileScore,
    },
  });

  // Log audit event
  await prisma.audit_log.create({
    data: {
      actor_user_id: adminUserId,
      action: 'GUIDE_UNSUSPENDED',
      resource_type: 'Guide',
      resource_id: guideId,
      after_state: { profileCompleteScore: profileScore, notes },
    },
  });

  logger.info('Guide unsuspended', { guideId, adminUserId, notes });

  return {
    guideId,
    status: 'ACTIVE',
    unsuspendedAt: new Date(),
    unsuspendedBy: adminUserId,
    notes,
  };
}
