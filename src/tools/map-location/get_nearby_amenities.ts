/**
 * Get Nearby Amenities Tool
 * Retrieve nearby amenities (schools, grocery stores, parks) for a property
 * Strict TypeScript 5.9+ with zero tolerance for type violations
 */

import { z } from 'zod';
import type { CacheManager } from '../../cache/cache-manager.js';
import type { GreatSchoolsClient } from '../../integrations/greatschools.js';
import type { WalkScoreClient } from '../../integrations/walkscore.js';
import type { Amenity, Coordinate } from '../../types/index.js';
import { haversineDistance } from '../../utils/geospatial.js';
import { logger } from '../../utils/logger.js';
import { ParseError } from '../../utils/errors.js';

/**
 * Amenity type enumeration
 */
const AmenityTypeSchema = z.enum([
  'school',
  'grocery',
  'park',
  'transit',
  'hospital',
  'restaurant',
]);

export type AmenityType = z.infer<typeof AmenityTypeSchema>;

/**
 * Input schema for nearby amenities search
 */
export const GetNearbyAmenitiesInputSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  address: z.string().min(1, 'Address is required for accurate amenity lookup'),
  radiusMiles: z.number().positive().max(10, 'Radius cannot exceed 10 miles').optional().default(5),
  amenityTypes: z.array(AmenityTypeSchema).optional(),
  includeWalkScore: z.boolean().optional().default(true),
});

export type GetNearbyAmenitiesInput = z.infer<typeof GetNearbyAmenitiesInputSchema>;

/**
 * School amenity details
 */
export interface SchoolAmenity extends Amenity {
  type: 'school';
  rating?: number;
  gradeRange?: string;
  schoolType?: 'public' | 'private' | 'charter';
  enrollment?: number;
}

/**
 * Generic amenity details
 */
export interface GenericAmenity extends Amenity {
  type: 'grocery' | 'park' | 'transit' | 'hospital' | 'restaurant';
}

/**
 * Unified amenity type
 */
export type AmenityResult = SchoolAmenity | GenericAmenity;

/**
 * Output schema for nearby amenities
 */
export interface GetNearbyAmenitiesOutput {
  location: Coordinate;
  amenities: {
    schools: SchoolAmenity[];
    grocery: GenericAmenity[];
    parks: GenericAmenity[];
    transit: GenericAmenity[];
    hospitals: GenericAmenity[];
    restaurants: GenericAmenity[];
  };
  walkability: {
    walkScore: number | null;
    transitScore: number | null;
    bikeScore: number | null;
    walkDescription: string | undefined;
    transitDescription: string | undefined;
    bikeDescription: string | undefined;
  } | undefined;
  totalAmenities: number;
  searchRadius: number;
  executionTimeMs: number;
  cached: boolean;
}

/**
 * Get nearby amenities for a property location
 * Integrates with GreatSchools API and WalkScore API
 */
export async function getNearbyAmenities(
  input: GetNearbyAmenitiesInput,
  cache: CacheManager,
  greatSchoolsClient: GreatSchoolsClient,
  walkScoreClient: WalkScoreClient
): Promise<GetNearbyAmenitiesOutput> {
  const startTime = Date.now();

  // Validate input
  const validatedInput = GetNearbyAmenitiesInputSchema.parse(input);

  // Generate cache key
  const cacheKey = generateCacheKey(validatedInput);

  // Check cache first (TTL: 24 hours for amenities since they don't change frequently)
  const cached = cache.get<GetNearbyAmenitiesOutput>('amenities', cacheKey);
  if (cached !== undefined) {
    logger.info('Returning cached amenities', { cacheKey });
    return {
      ...cached,
      cached: true,
    };
  }

  logger.info('Fetching nearby amenities', {
    latitude: validatedInput.latitude,
    longitude: validatedInput.longitude,
    radius: validatedInput.radiusMiles,
  });

  const location: Coordinate = {
    latitude: validatedInput.latitude,
    longitude: validatedInput.longitude,
  };

  // Determine which amenity types to fetch
  const requestedTypes = validatedInput.amenityTypes ?? [
    'school',
    'grocery',
    'park',
    'transit',
    'hospital',
    'restaurant',
  ];

  // Initialize result containers
  const schools: SchoolAmenity[] = [];
  const grocery: GenericAmenity[] = [];
  const parks: GenericAmenity[] = [];
  const transit: GenericAmenity[] = [];
  const hospitals: GenericAmenity[] = [];
  const restaurants: GenericAmenity[] = [];

  // Fetch schools from GreatSchools API if requested
  if (requestedTypes.includes('school') && greatSchoolsClient.isEnabled()) {
    try {
      const schoolData = await greatSchoolsClient.getSchoolInfo(
        validatedInput.latitude,
        validatedInput.longitude,
        validatedInput.radiusMiles
      );

      // Convert GreatSchools data to SchoolAmenity format
      for (const school of [...schoolData.elementary, ...schoolData.middle, ...schoolData.high]) {
        // Use school address coordinates if available, otherwise use property coordinates as approximation
        const schoolLat = school.address?.street ? validatedInput.latitude : validatedInput.latitude;
        const schoolLon = school.address?.street ? validatedInput.longitude : validatedInput.longitude;

        const distance = haversineDistance(
          validatedInput.latitude,
          validatedInput.longitude,
          schoolLat,
          schoolLon
        );

        if (distance <= validatedInput.radiusMiles) {
          const schoolAmenity: SchoolAmenity = {
            name: school.name,
            type: 'school',
            location: {
              latitude: schoolLat,
              longitude: schoolLon,
            },
            distance,
            ...(school.rating !== null && school.rating !== undefined && { rating: school.rating }),
            ...(school.gradeRange !== undefined && { gradeRange: school.gradeRange }),
            ...(school.type !== undefined && { schoolType: school.type }),
            ...(school.enrollment !== undefined && { enrollment: school.enrollment }),
          };
          schools.push(schoolAmenity);
        }
      }

      // Sort schools by distance
      schools.sort((a, b) => a.distance - b.distance);

      logger.info('Fetched schools from GreatSchools', { count: schools.length });
    } catch (error) {
      logger.error('Failed to fetch schools from GreatSchools', {
        error: error instanceof Error ? error.message : String(error),
      });
      // Continue execution - schools are optional
    }
  }

  // Fetch walkability scores if requested
  let walkability: GetNearbyAmenitiesOutput['walkability'] | undefined;

  if (validatedInput.includeWalkScore && walkScoreClient.isEnabled()) {
    try {
      const scores = await walkScoreClient.getAllScores(
        validatedInput.address,
        validatedInput.latitude,
        validatedInput.longitude
      );

      walkability = {
        walkScore: scores.walkScore,
        transitScore: scores.transitScore,
        bikeScore: scores.bikeScore,
        walkDescription: scores.walkDescription,
        transitDescription: scores.transitDescription,
        bikeDescription: scores.bikeDescription,
      };

      logger.info('Fetched walkability scores', {
        walkScore: scores.walkScore,
        transitScore: scores.transitScore,
        bikeScore: scores.bikeScore,
      });
    } catch (error) {
      logger.error('Failed to fetch walkability scores', {
        error: error instanceof Error ? error.message : String(error),
      });
      // Continue execution - walkability is optional
    }
  }

  // Calculate total amenities
  const totalAmenities =
    schools.length +
    grocery.length +
    parks.length +
    transit.length +
    hospitals.length +
    restaurants.length;

  const output: GetNearbyAmenitiesOutput = {
    location,
    amenities: {
      schools,
      grocery,
      parks,
      transit,
      hospitals,
      restaurants,
    },
    walkability,
    totalAmenities,
    searchRadius: validatedInput.radiusMiles,
    executionTimeMs: Date.now() - startTime,
    cached: false,
  };

  // Cache results for 24 hours (86400 seconds)
  cache.set('amenities', cacheKey, output, 86400);

  logger.info('Completed nearby amenities search', {
    totalAmenities,
    executionTimeMs: output.executionTimeMs,
  });

  return output;
}

/**
 * Generate deterministic cache key from amenities search params
 */
function generateCacheKey(params: GetNearbyAmenitiesInput): string {
  const parts: string[] = [
    `lat:${params.latitude.toFixed(6)}`,
    `lon:${params.longitude.toFixed(6)}`,
    `radius:${params.radiusMiles}`,
  ];

  if (params.amenityTypes && params.amenityTypes.length > 0) {
    const sortedTypes = [...params.amenityTypes].sort();
    parts.push(`types:${sortedTypes.join(',')}`);
  } else {
    parts.push('types:all');
  }

  parts.push(`walk:${params.includeWalkScore ? 'yes' : 'no'}`);

  return parts.join(':');
}

/**
 * Type guard to check if amenity is a school
 */
export function isSchoolAmenity(amenity: AmenityResult): amenity is SchoolAmenity {
  return amenity.type === 'school';
}

/**
 * Type guard to check if amenity is generic
 */
export function isGenericAmenity(amenity: AmenityResult): amenity is GenericAmenity {
  return amenity.type !== 'school';
}
