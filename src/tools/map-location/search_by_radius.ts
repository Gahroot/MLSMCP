/**
 * Search by Radius Tool
 * Search for listings within a radius of a center point
 * Strict TypeScript 5.9+ with zero tolerance for type violations
 */

import { z } from 'zod';
import type { CacheManager } from '../../cache/cache-manager.js';
import type { BrowserPool } from '../../scrapers/browser-pool.js';
import type { ListingSearchResult } from '../../types/listing.js';
import { haversineDistance } from '../../utils/geospatial.js';
import { searchListings, type SearchListingsInput } from '../search-listing/search-listings.js';

/**
 * Input schema for radius search
 */
export const SearchByRadiusInputSchema = z.object({
  center: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }),
  radiusMiles: z.number().positive().max(50, 'Radius cannot exceed 50 miles'),
  location: z.string().min(1, 'Location context required (e.g., "Birmingham, MI")'),
  minPrice: z.number().positive().optional(),
  maxPrice: z.number().positive().optional(),
  beds: z.number().nonnegative().optional(),
  baths: z.number().nonnegative().optional(),
  propertyType: z.enum([
    'Single Family',
    'Condo',
    'Townhouse',
    'Multi-Family',
    'Land',
    'Commercial',
    'Mobile/Manufactured',
    'Apartment',
  ]).optional(),
  status: z.enum([
    'Active',
    'Pending',
    'Sold',
    'Contingent',
    'Coming Soon',
    'Off Market',
    'Withdrawn',
    'Expired',
  ]).optional(),
});

export type SearchByRadiusInput = z.infer<typeof SearchByRadiusInputSchema>;

/**
 * Output schema for radius search
 */
export interface SearchByRadiusOutput {
  results: Array<ListingSearchResult & { distanceFromCenter: number }>;
  totalCount: number;
  centerPoint: { latitude: number; longitude: number };
  radiusMiles: number;
  searchParams: SearchByRadiusInput;
  executionTimeMs: number;
  cached: boolean;
}

/**
 * Search for listings within radius of a center point
 * Uses Haversine formula for accurate distance calculation
 */
export async function searchByRadius(
  input: SearchByRadiusInput,
  browserPool: BrowserPool,
  cache: CacheManager
): Promise<SearchByRadiusOutput> {
  const startTime = Date.now();

  // Validate input
  const validatedInput = SearchByRadiusInputSchema.parse(input);

  // Generate cache key
  const cacheKey = generateCacheKey(validatedInput);

  // Check cache first (TTL: 15 minutes)
  const cached = cache.get<SearchByRadiusOutput>('radiusSearch', cacheKey);
  if (cached !== undefined) {
    return {
      ...cached,
      cached: true,
    };
  }

  // Get all listings in the general area
  const searchInput: SearchListingsInput = {
    location: validatedInput.location,
    minPrice: validatedInput.minPrice,
    maxPrice: validatedInput.maxPrice,
    beds: validatedInput.beds,
    baths: validatedInput.baths,
    propertyType: validatedInput.propertyType,
    status: validatedInput.status,
  };

  const areaSearchResults = await searchListings(searchInput, browserPool, cache);

  // Filter and calculate distance for each listing
  const resultsWithDistance = areaSearchResults.results
    .map((listing) => {
      // TODO: Extract actual coordinates from listing data
      // For now using stub coordinates
      const distance = haversineDistance(
        validatedInput.center.latitude,
        validatedInput.center.longitude,
        0, // TODO: listing.latitude
        0  // TODO: listing.longitude
      );

      return {
        ...listing,
        distanceFromCenter: distance,
      };
    })
    .filter((listing) => listing.distanceFromCenter <= validatedInput.radiusMiles)
    .sort((a, b) => a.distanceFromCenter - b.distanceFromCenter); // Sort by distance

  const output: SearchByRadiusOutput = {
    results: resultsWithDistance,
    totalCount: resultsWithDistance.length,
    centerPoint: validatedInput.center,
    radiusMiles: validatedInput.radiusMiles,
    searchParams: validatedInput,
    executionTimeMs: Date.now() - startTime,
    cached: false,
  };

  // Cache results for 15 minutes
  cache.set('radiusSearch', cacheKey, output, 900);

  return output;
}

/**
 * Generate deterministic cache key from radius search params
 */
function generateCacheKey(params: SearchByRadiusInput): string {
  const parts: string[] = [
    `radius:${params.center.latitude.toFixed(4)},${params.center.longitude.toFixed(4)}:${params.radiusMiles}`,
    `loc:${params.location.toLowerCase().replace(/\s+/g, '-')}`,
  ];

  if (params.minPrice !== undefined) parts.push(`minp:${params.minPrice}`);
  if (params.maxPrice !== undefined) parts.push(`maxp:${params.maxPrice}`);
  if (params.beds !== undefined) parts.push(`beds:${params.beds}`);
  if (params.baths !== undefined) parts.push(`baths:${params.baths}`);
  if (params.propertyType) parts.push(`type:${params.propertyType.replace(/\s+/g, '-')}`);
  if (params.status) parts.push(`status:${params.status.replace(/\s+/g, '-')}`);

  return parts.join(':');
}
