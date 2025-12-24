/**
 * Availability Service
 * Business logic for guide availability management
 */

import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logger.js';
import { NotFoundError, BadRequestError } from '../middleware/errors.js';
import type { AvailabilityBlock, AvailabilityStatus } from '../types/index.js';
import type {
  SetAvailabilityInput,
  BulkAvailabilityInput,
} from '../validators/schemas.js';

/**
 * Converts database availability block to AvailabilityBlock type
 */
function toAvailabilityBlock(block: {
  id: string;
  guide_id: string;
  date: Date;
  status: string;
  reason: string | null;
  created_at: Date;
  updated_at: Date;
}): AvailabilityBlock {
  return {
    id: block.id,
    guideId: block.guide_id,
    date: block.date,
    status: block.status as AvailabilityStatus,
    reason: block.reason,
    createdAt: block.created_at,
    updatedAt: block.updated_at,
  };
}

/**
 * Gets availability for a guide within a date range
 */
export async function getAvailability(
  guideId: string,
  startDate: string,
  endDate: string
): Promise<AvailabilityBlock[]> {
  // Verify guide exists
  const guide = await prisma.guides.findUnique({
    where: { id: guideId },
    select: { id: true },
  });

  if (!guide) {
    throw new NotFoundError('Guide not found');
  }

  const start = new Date(startDate);
  const end = new Date(endDate);

  const blocks = await prisma.availability_blocks.findMany({
    where: {
      guide_id: guideId,
      date: {
        gte: start,
        lte: end,
      },
    },
    orderBy: { date: 'asc' },
  });

  return blocks.map(toAvailabilityBlock);
}

/**
 * Sets availability for a single date
 */
export async function setAvailability(
  guideId: string,
  input: SetAvailabilityInput
): Promise<AvailabilityBlock> {
  const date = new Date(input.date);
  date.setHours(0, 0, 0, 0);

  // Validate date is not in the past
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (date < today) {
    throw new BadRequestError('Cannot set availability for past dates');
  }

  // Check for confirmed bookings on this date
  if (input.status === 'UNAVAILABLE') {
    const hasBooking = await prisma.bookings.findFirst({
      where: {
        guide_id: guideId,
        status: { in: ['PENDING', 'CONFIRMED'] },
        start_date: { lte: date },
        end_date: { gte: date },
      },
    });

    if (hasBooking) {
      throw new BadRequestError('Cannot mark as unavailable: date has active bookings');
    }
  }

  // Upsert the availability block
  const block = await prisma.availability_blocks.upsert({
    where: {
      uq_availability_guide_date: {
        guide_id: guideId,
        date: date,
      },
    },
    create: {
      guide_id: guideId,
      date: date,
      status: input.status as 'AVAILABLE' | 'UNAVAILABLE' | 'HOLD',
      reason: input.reason,
    },
    update: {
      status: input.status as 'AVAILABLE' | 'UNAVAILABLE' | 'HOLD',
      reason: input.reason,
      updated_at: new Date(),
    },
  });

  logger.debug('Availability set', {
    guideId,
    date: input.date,
    status: input.status,
  });

  return toAvailabilityBlock(block);
}

/**
 * Sets availability for a range of dates
 */
export async function setBulkAvailability(
  guideId: string,
  input: BulkAvailabilityInput
): Promise<{ created: number; updated: number }> {
  const start = new Date(input.startDate);
  const end = new Date(input.endDate);

  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);

  // Validate dates not in the past
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (start < today) {
    throw new BadRequestError('Start date cannot be in the past');
  }

  // Parse excluded dates
  const excludedDates = new Set(
    input.excludeDates?.map((d) => new Date(d).toISOString().split('T')[0]) ?? []
  );

  // Check for bookings if setting to unavailable
  if (input.status === 'UNAVAILABLE') {
    const conflictingBookings = await prisma.bookings.count({
      where: {
        guide_id: guideId,
        status: { in: ['PENDING', 'CONFIRMED'] },
        start_date: { lte: end },
        end_date: { gte: start },
      },
    });

    if (conflictingBookings > 0) {
      throw new BadRequestError(
        `Cannot set as unavailable: ${conflictingBookings} booking(s) in date range`
      );
    }
  }

  // Generate all dates in range
  const dates: Date[] = [];
  const current = new Date(start);

  while (current <= end) {
    const dateStr = current.toISOString().split('T')[0];
    if (!excludedDates.has(dateStr)) {
      dates.push(new Date(current));
    }
    current.setDate(current.getDate() + 1);
  }

  if (dates.length === 0) {
    return { created: 0, updated: 0 };
  }

  // Get existing availability blocks
  const existing = await prisma.availability_blocks.findMany({
    where: {
      guide_id: guideId,
      date: { in: dates },
    },
    select: { date: true },
  });

  const existingDates = new Set(existing.map((e) => e.date.toISOString().split('T')[0]));

  // Prepare upsert operations using transaction
  const result = await prisma.$transaction(async (tx) => {
    let created = 0;
    let updated = 0;

    for (const date of dates) {
      const dateStr = date.toISOString().split('T')[0];

      if (existingDates.has(dateStr)) {
        await tx.availability_blocks.update({
          where: {
            uq_availability_guide_date: {
              guide_id: guideId,
              date: date,
            },
          },
          data: {
            status: input.status as 'AVAILABLE' | 'UNAVAILABLE' | 'HOLD',
            reason: input.reason,
            updated_at: new Date(),
          },
        });
        updated++;
      } else {
        await tx.availability_blocks.create({
          data: {
            guide_id: guideId,
            date: date,
            status: input.status as 'AVAILABLE' | 'UNAVAILABLE' | 'HOLD',
            reason: input.reason,
          },
        });
        created++;
      }
    }

    return { created, updated };
  });

  logger.info('Bulk availability set', {
    guideId,
    startDate: input.startDate,
    endDate: input.endDate,
    status: input.status,
    created: result.created,
    updated: result.updated,
  });

  return result;
}

/**
 * Deletes availability block (reverts to default)
 */
export async function deleteAvailability(guideId: string, date: string): Promise<void> {
  const dateObj = new Date(date);
  dateObj.setHours(0, 0, 0, 0);

  const existing = await prisma.availability_blocks.findUnique({
    where: {
      uq_availability_guide_date: {
        guide_id: guideId,
        date: dateObj,
      },
    },
  });

  if (!existing) {
    throw new NotFoundError('Availability block not found');
  }

  await prisma.availability_blocks.delete({
    where: { id: existing.id },
  });

  logger.debug('Availability deleted', { guideId, date });
}

/**
 * Gets available dates for a guide within a range
 */
export async function getAvailableDates(
  guideId: string,
  startDate: string,
  endDate: string
): Promise<string[]> {
  const start = new Date(startDate);
  const end = new Date(endDate);

  // Get availability blocks marked as available
  const availableBlocks = await prisma.availability_blocks.findMany({
    where: {
      guide_id: guideId,
      date: { gte: start, lte: end },
      status: 'AVAILABLE',
    },
    select: { date: true },
  });

  const availableDates = new Set(
    availableBlocks.map((b) => b.date.toISOString().split('T')[0])
  );

  // Get dates with confirmed/pending bookings
  const bookedDates = await getBookedDates(guideId, startDate, endDate);
  const bookedSet = new Set(bookedDates);

  // Filter out booked dates
  return Array.from(availableDates)
    .filter((d) => !bookedSet.has(d))
    .sort();
}

/**
 * Gets dates that are booked (have confirmed or pending bookings)
 */
export async function getBookedDates(
  guideId: string,
  startDate: string,
  endDate: string
): Promise<string[]> {
  const start = new Date(startDate);
  const end = new Date(endDate);

  const bookings = await prisma.bookings.findMany({
    where: {
      guide_id: guideId,
      status: { in: ['PENDING', 'CONFIRMED'] },
      start_date: { lte: end },
      end_date: { gte: start },
    },
    select: { start_date: true, end_date: true },
  });

  const bookedDates: Set<string> = new Set();

  for (const booking of bookings) {
    const current = new Date(Math.max(booking.start_date.getTime(), start.getTime()));
    const bookingEnd = new Date(Math.min(booking.end_date.getTime(), end.getTime()));

    while (current <= bookingEnd) {
      bookedDates.add(current.toISOString().split('T')[0]);
      current.setDate(current.getDate() + 1);
    }
  }

  return Array.from(bookedDates).sort();
}

/**
 * Checks if guide is available for a date range
 */
export async function isGuideAvailable(
  guideId: string,
  startDate: string,
  endDate: string
): Promise<boolean> {
  const start = new Date(startDate);
  const end = new Date(endDate);

  // Check for conflicting bookings
  const conflictingBookings = await prisma.bookings.count({
    where: {
      guide_id: guideId,
      status: { in: ['PENDING', 'CONFIRMED'] },
      start_date: { lte: end },
      end_date: { gte: start },
    },
  });

  if (conflictingBookings > 0) {
    return false;
  }

  // Check if all dates in range are marked as available
  const daysCount =
    Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

  const availableCount = await prisma.availability_blocks.count({
    where: {
      guide_id: guideId,
      date: { gte: start, lte: end },
      status: 'AVAILABLE',
    },
  });

  // All days must be marked as available
  return availableCount === daysCount;
}
