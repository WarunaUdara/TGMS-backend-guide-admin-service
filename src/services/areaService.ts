/**
 * Area Service
 * Business logic for geographic area management
 */

import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logger.js';
import { NotFoundError, ConflictError } from '../middleware/errors.js';
import type { Area, AreaSummary, PaginatedResponse } from '../types/index.js';
import type { AreaSearchQuery, AddGuideAreaInput } from '../validators/schemas.js';

/**
 * Converts database area to Area type
 */
function toArea(area: {
  id: string;
  country_code: string;
  region_code: string | null;
  city: string | null;
  canonical_name: string;
  level: string;
  geometry: string | null;
}): Area {
  return {
    id: area.id,
    countryCode: area.country_code,
    regionCode: area.region_code,
    city: area.city,
    canonicalName: area.canonical_name,
    level: area.level as 'country' | 'region' | 'city',
    geometry: area.geometry,
  };
}

/**
 * Converts to AreaSummary
 */
function toAreaSummary(area: {
  id: string;
  canonical_name: string;
  level: string;
  country_code: string;
}): AreaSummary {
  return {
    id: area.id,
    canonicalName: area.canonical_name,
    level: area.level as 'country' | 'region' | 'city',
    countryCode: area.country_code,
  };
}

/**
 * Gets an area by ID
 */
export async function getAreaById(areaId: string): Promise<Area> {
  const area = await prisma.areas.findUnique({
    where: { id: areaId },
  });

  if (!area) {
    throw new NotFoundError('Area not found');
  }

  return toArea(area);
}

/**
 * Searches areas with filtering and pagination
 */
export async function searchAreas(
  query: AreaSearchQuery
): Promise<PaginatedResponse<Area>> {
  const {
    countryCode,
    regionCode,
    city,
    level,
    query: searchQuery,
    page = 0,
    pageSize = 20,
  } = query;

  const where: Prisma.areasWhereInput = {};

  if (countryCode) {
    where.country_code = countryCode;
  }

  if (regionCode) {
    where.region_code = regionCode;
  }

  if (city) {
    where.city = { contains: city, mode: 'insensitive' };
  }

  if (level) {
    where.level = level;
  }

  if (searchQuery) {
    where.canonical_name = { contains: searchQuery, mode: 'insensitive' };
  }

  const [totalElements, areas] = await Promise.all([
    prisma.areas.count({ where }),
    prisma.areas.findMany({
      where,
      orderBy: { canonical_name: 'asc' },
      skip: page * pageSize,
      take: pageSize,
    }),
  ]);

  const totalPages = Math.ceil(totalElements / pageSize);

  return {
    content: areas.map(toArea),
    pageNumber: page,
    pageSize,
    totalElements,
    totalPages,
    first: page === 0,
    last: page >= totalPages - 1,
    empty: areas.length === 0,
  };
}

/**
 * Gets all areas for a guide
 */
export async function getGuideAreas(guideId: string): Promise<AreaSummary[]> {
  const guideAreas = await prisma.guide_areas.findMany({
    where: { guide_id: guideId },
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
    orderBy: { added_at: 'desc' },
  });

  return guideAreas.map((ga) => toAreaSummary(ga.area));
}

/**
 * Adds an area to a guide's service areas
 */
export async function addGuideArea(
  guideId: string,
  input: AddGuideAreaInput
): Promise<AreaSummary> {
  // Verify guide exists
  const guide = await prisma.guides.findUnique({
    where: { id: guideId },
  });

  if (!guide) {
    throw new NotFoundError('Guide not found');
  }

  // Verify area exists
  const area = await prisma.areas.findUnique({
    where: { id: input.areaId },
  });

  if (!area) {
    throw new NotFoundError('Area not found');
  }

  // Check if already exists
  const existing = await prisma.guide_areas.findUnique({
    where: {
      uq_guide_area: {
        guide_id: guideId,
        area_id: input.areaId,
      },
    },
  });

  if (existing) {
    throw new ConflictError('Area already added to guide');
  }

  await prisma.guide_areas.create({
    data: {
      guide_id: guideId,
      area_id: input.areaId,
      allowed_scope: input.allowedScope,
    },
  });

  logger.info('Area added to guide', { guideId, areaId: input.areaId });

  return toAreaSummary(area);
}

/**
 * Removes an area from a guide's service areas
 */
export async function removeGuideArea(
  guideId: string,
  areaId: string
): Promise<void> {
  const guideArea = await prisma.guide_areas.findUnique({
    where: {
      uq_guide_area: {
        guide_id: guideId,
        area_id: areaId,
      },
    },
  });

  if (!guideArea) {
    throw new NotFoundError('Area not found in guide areas');
  }

  await prisma.guide_areas.delete({
    where: { id: guideArea.id },
  });

  logger.info('Area removed from guide', { guideId, areaId });
}

/**
 * Gets areas by country code
 */
export async function getAreasByCountry(
  countryCode: string
): Promise<AreaSummary[]> {
  const areas = await prisma.areas.findMany({
    where: { country_code: countryCode },
    select: {
      id: true,
      canonical_name: true,
      level: true,
      country_code: true,
    },
    orderBy: [
      { level: 'asc' },
      { canonical_name: 'asc' },
    ],
  });

  return areas.map(toAreaSummary);
}

/**
 * Gets regions for a country
 */
export async function getRegions(countryCode: string): Promise<AreaSummary[]> {
  const areas = await prisma.areas.findMany({
    where: {
      country_code: countryCode,
      level: 'region',
    },
    select: {
      id: true,
      canonical_name: true,
      level: true,
      country_code: true,
    },
    orderBy: { canonical_name: 'asc' },
  });

  return areas.map(toAreaSummary);
}

/**
 * Gets cities for a region
 */
export async function getCities(
  countryCode: string,
  regionCode: string
): Promise<AreaSummary[]> {
  const areas = await prisma.areas.findMany({
    where: {
      country_code: countryCode,
      region_code: regionCode,
      level: 'city',
    },
    select: {
      id: true,
      canonical_name: true,
      level: true,
      country_code: true,
    },
    orderBy: { canonical_name: 'asc' },
  });

  return areas.map(toAreaSummary);
}

/**
 * Gets popular areas (by guide count)
 */
export async function getPopularAreas(limit: number = 10): Promise<AreaSummary[]> {
  const popularAreas = await prisma.guide_areas.groupBy({
    by: ['area_id'],
    _count: { area_id: true },
    orderBy: { _count: { area_id: 'desc' } },
    take: limit,
  });

  if (popularAreas.length === 0) {
    return [];
  }

  const areas = await prisma.areas.findMany({
    where: {
      id: { in: popularAreas.map((pa) => pa.area_id) },
    },
    select: {
      id: true,
      canonical_name: true,
      level: true,
      country_code: true,
    },
  });

  // Sort by popularity
  const areaMap = new Map(areas.map((a) => [a.id, a]));
  return popularAreas
    .map((pa) => areaMap.get(pa.area_id))
    .filter((a): a is NonNullable<typeof a> => a !== undefined)
    .map(toAreaSummary);
}
