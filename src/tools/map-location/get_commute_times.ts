/**
 * Get Commute Times Tool
 * Calculate commute times from property to multiple destinations
 * Strict TypeScript 5.9+ with zero tolerance for type violations
 */

import { z } from 'zod';
import type { CacheManager } from '../../cache/cache-manager.js';
import type { CommuteTime, Coordinate } from '../../types/index.js';
import { estimateDriveTime, haversineDistance } from '../../utils/geospatial.js';
import { logger } from '../../utils/logger.js';
import { ParseError } from '../../utils/errors.js';

/**
 * Single destination for commute calculation
 */
export const DestinationSchema = z.object({
  name: z.string().min(1, 'Destination name is required'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  address: z.string().optional(),
});

export type Destination = z.infer<typeof DestinationSchema>;

/**
 * Input schema for commute times calculation
 */
export const GetCommuteTimesInputSchema = z.object({
  origin: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    address: z.string().optional(),
  }),
  destinations: z
    .array(DestinationSchema)
    .min(1, 'At least one destination is required')
    .max(10, 'Maximum 10 destinations allowed'),
  transportMode: z.enum(['drive', 'transit', 'walk', 'bike']).default('drive'),
});

export type GetCommuteTimesInput = z.infer<typeof GetCommuteTimesInputSchema>;

/**
 * Commute result for a single destination
 */
export interface CommuteResult extends CommuteTime {
  destination: string;
  destinationAddress: string | undefined;
  transportMode: 'drive' | 'transit' | 'walk' | 'bike';
}

/**
 * Output schema for commute times
 */
export interface GetCommuteTimesOutput {
  origin: Coordinate;
  originAddress: string | undefined;
  commutes: CommuteResult[];
  totalDestinations: number;
  averageCommuteTime: number;
  transportMode: 'drive' | 'transit' | 'walk' | 'bike';
  executionTimeMs: number;
  cached: boolean;
  estimationMethod: 'haversine' | 'external_api';
}

/**
 * Calculate commute times from property to multiple destinations
 * Uses Haversine distance and linear time estimation for MVP
 * Can be enhanced with external routing APIs (Google Maps, Mapbox, etc.)
 */
export async function getCommuteTimes(
  input: GetCommuteTimesInput,
  cache: CacheManager
): Promise<GetCommuteTimesOutput> {
  const startTime = Date.now();

  // Validate input
  const validatedInput = GetCommuteTimesInputSchema.parse(input);

  // Generate cache key
  const cacheKey = generateCacheKey(validatedInput);

  // Check cache first (TTL: 7 days since commute times are relatively stable)
  const cached = cache.get<GetCommuteTimesOutput>('commuteTimes', cacheKey);
  if (cached !== undefined) {
    logger.info('Returning cached commute times', { cacheKey });
    return {
      ...cached,
      cached: true,
    };
  }

  logger.info('Calculating commute times', {
    origin: validatedInput.origin,
    destinationCount: validatedInput.destinations.length,
    transportMode: validatedInput.transportMode,
  });

  const origin: Coordinate = {
    latitude: validatedInput.origin.latitude,
    longitude: validatedInput.origin.longitude,
  };

  // Calculate commute for each destination
  const commutes: CommuteResult[] = [];

  for (const destination of validatedInput.destinations) {
    const destinationCoord: Coordinate = {
      latitude: destination.latitude,
      longitude: destination.longitude,
    };

    // Calculate straight-line distance using Haversine formula
    const distance = haversineDistance(
      origin.latitude,
      origin.longitude,
      destinationCoord.latitude,
      destinationCoord.longitude
    );

    // Estimate commute time based on transport mode
    const commuteTime = calculateCommuteTime(distance, validatedInput.transportMode);

    const commuteResult: CommuteResult = {
      destination: destination.name,
      destinationAddress: destination.address,
      location: destinationCoord,
      driveTime: commuteTime,
      distance,
      transportMode: validatedInput.transportMode,
    };
    commutes.push(commuteResult);
  }

  // Sort by commute time (shortest first)
  commutes.sort((a, b) => a.driveTime - b.driveTime);

  // Calculate average commute time
  const totalCommuteTime = commutes.reduce((sum, c) => sum + c.driveTime, 0);
  const averageCommuteTime =
    commutes.length > 0 ? Math.round(totalCommuteTime / commutes.length) : 0;

  const output: GetCommuteTimesOutput = {
    origin,
    originAddress: validatedInput.origin.address,
    commutes,
    totalDestinations: commutes.length,
    averageCommuteTime,
    transportMode: validatedInput.transportMode,
    executionTimeMs: Date.now() - startTime,
    cached: false,
    estimationMethod: 'haversine',
  };

  // Cache results for 7 days (604800 seconds)
  cache.set('commuteTimes', cacheKey, output, 604800);

  logger.info('Completed commute times calculation', {
    totalDestinations: output.totalDestinations,
    averageCommuteTime: output.averageCommuteTime,
    executionTimeMs: output.executionTimeMs,
  });

  return output;
}

/**
 * Calculate commute time based on distance and transport mode
 * Uses simplified linear models for MVP
 */
function calculateCommuteTime(distanceMiles: number, mode: 'drive' | 'transit' | 'walk' | 'bike'): number {
  switch (mode) {
    case 'drive':
      // Average speed: 30 mph in urban areas
      return estimateDriveTime(distanceMiles);

    case 'transit':
      // Average speed: 20 mph (includes wait times, stops)
      return Math.round((distanceMiles / 20) * 60);

    case 'bike':
      // Average speed: 12 mph
      return Math.round((distanceMiles / 12) * 60);

    case 'walk':
      // Average speed: 3 mph
      return Math.round((distanceMiles / 3) * 60);

    default:
      // Exhaustive check - should never reach here
      const _exhaustive: never = mode;
      return estimateDriveTime(distanceMiles);
  }
}

/**
 * Generate deterministic cache key from commute times params
 */
function generateCacheKey(params: GetCommuteTimesInput): string {
  const originKey = `origin:${params.origin.latitude.toFixed(6)},${params.origin.longitude.toFixed(6)}`;

  // Sort destinations by coordinates for consistent cache key
  const sortedDestinations = [...params.destinations].sort((a, b) => {
    if (a.latitude !== b.latitude) {
      return a.latitude - b.latitude;
    }
    return a.longitude - b.longitude;
  });

  const destinationsKey = sortedDestinations
    .map((d) => `${d.latitude.toFixed(6)},${d.longitude.toFixed(6)}`)
    .join('|');

  return `${originKey}:mode:${params.transportMode}:dests:${destinationsKey}`;
}

/**
 * Helper function to create a destination from coordinates and name
 */
export function createDestination(
  name: string,
  latitude: number,
  longitude: number,
  address?: string
): Destination {
  const parsed = DestinationSchema.parse({
    name,
    latitude,
    longitude,
    address,
  });

  return parsed;
}

/**
 * Helper function to validate multiple destinations
 */
export function validateDestinations(destinations: Destination[]): Destination[] {
  if (destinations.length === 0) {
    throw new ParseError('At least one destination is required', {
      destinationCount: 0,
    });
  }

  if (destinations.length > 10) {
    throw new ParseError('Maximum 10 destinations allowed', {
      destinationCount: destinations.length,
    });
  }

  return destinations.map((d) => DestinationSchema.parse(d));
}

/**
 * Categorize commute time into human-readable ranges
 */
export function categorizeCommuteTime(minutes: number): string {
  if (minutes <= 15) {
    return 'Very Short (≤15 min)';
  }

  if (minutes <= 30) {
    return 'Short (15-30 min)';
  }

  if (minutes <= 45) {
    return 'Moderate (30-45 min)';
  }

  if (minutes <= 60) {
    return 'Long (45-60 min)';
  }

  return 'Very Long (>60 min)';
}

/**
 * Get commute time range statistics for multiple destinations
 */
export function getCommuteStatistics(commutes: CommuteResult[]): {
  shortest: number;
  longest: number;
  average: number;
  median: number;
} {
  if (commutes.length === 0) {
    return {
      shortest: 0,
      longest: 0,
      average: 0,
      median: 0,
    };
  }

  const times = commutes.map((c) => c.driveTime).sort((a, b) => a - b);
  const shortest = times[0] ?? 0;
  const longest = times[times.length - 1] ?? 0;
  const average = Math.round(times.reduce((sum, t) => sum + t, 0) / times.length);

  const mid = Math.floor(times.length / 2);
  const median =
    times.length % 2 === 0
      ? Math.round(((times[mid - 1] ?? 0) + (times[mid] ?? 0)) / 2)
      : times[mid] ?? 0;

  return {
    shortest,
    longest,
    average,
    median,
  };
}
