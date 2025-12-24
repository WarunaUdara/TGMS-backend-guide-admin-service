/**
 * Review Service
 * Business logic for guide reviews (read-only from Guide Service perspective)
 */

import { prisma } from '../lib/prisma.js';
import { NotFoundError } from '../middleware/errors.js';
import type { GuideReview, PaginatedResponse, ReviewSummary } from '../types/index.js';

/**
 * Gets paginated reviews for a guide
 */
export async function getGuideReviews(
  guideId: string,
  page: number = 0,
  pageSize: number = 20
): Promise<PaginatedResponse<GuideReview>> {
  // Verify guide exists
  const guide = await prisma.guides.findUnique({
    where: { id: guideId },
    select: { id: true },
  });

  if (!guide) {
    throw new NotFoundError('Guide not found');
  }

  const where = {
    guide_id: guideId,
    moderated_status: 'APPROVED' as const,
  };

  const [totalElements, reviews] = await Promise.all([
    prisma.reviews.count({ where }),
    prisma.reviews.findMany({
      where,
      include: {
        customer: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { created_at: 'desc' },
      skip: page * pageSize,
      take: pageSize,
    }),
  ]);

  const totalPages = Math.ceil(totalElements / pageSize);

  return {
    content: reviews.map((r) => ({
      id: r.id,
      bookingId: r.booking_id,
      rating: r.rating,
      body: r.body,
      createdAt: r.created_at,
      customer: {
        id: r.customer.id,
        name: r.customer.name,
      },
    })),
    pageNumber: page,
    pageSize,
    totalElements,
    totalPages,
    first: page === 0,
    last: page >= totalPages - 1,
    empty: reviews.length === 0,
  };
}

/**
 * Gets review summary statistics for a guide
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
 * Gets recent reviews for a guide
 */
export async function getRecentReviews(
  guideId: string,
  limit: number = 5
): Promise<GuideReview[]> {
  const reviews = await prisma.reviews.findMany({
    where: {
      guide_id: guideId,
      moderated_status: 'APPROVED',
    },
    include: {
      customer: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: { created_at: 'desc' },
    take: limit,
  });

  return reviews.map((r) => ({
    id: r.id,
    bookingId: r.booking_id,
    rating: r.rating,
    body: r.body,
    createdAt: r.created_at,
    customer: {
      id: r.customer.id,
      name: r.customer.name,
    },
  }));
}
