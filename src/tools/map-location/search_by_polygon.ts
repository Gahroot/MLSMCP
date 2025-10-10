/**
 * Search by Polygon Tool
 * Search for listings within a custom polygon boundary
 * Strict TypeScript 5.9+ with zero tolerance for type violations
 */

import { z } from 'zod';
import type { CacheManager } from '../../cache/cache-manager.js';
import type { BrowserPool } from '../../scrapers/browser-pool.js';
import type { Coordinate } from '../../types/index.js';
import type { ListingSearchResult, PropertyStatus, PropertyType } from '../../types/listing.js';
import { isPointInPolygon } from '../../utils/geospatial.js';
import { searchListings, type SearchListingsInput } from '../search-listing/search-listings.js';

/**
 * Input schema for polygon search
 */
export const SearchByPolygonInputSchema = z.object({
  polygon: z.array(
    z.object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
  ).min(3, 'Polygon must have at least 3 points'),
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

export type SearchByPolygonInput = z.infer<typeof SearchByPolygonInputSchema>;

/**
 * Output schema for polygon search
 */
export interface SearchByPolygonOutput {
  results: ListingSearchResult[];
  totalCount: number;
  polygonArea: number; // square miles (approximate)
  searchParams: SearchByPolygonInput;
  executionTimeMs: number;
  cached: boolean;
}

/**
 * Search for listings within a custom polygon boundary
 * Uses geospatial filtering with ray-casting algorithm
 */
export async function searchByPolygon(
  input: SearchByPolygonInput,
  browserPool: BrowserPool,
  cache: CacheManager
): Promise<SearchByPolygonOutput> {
  const startTime = Date.now();

  // Validate input
  const validatedInput = SearchByPolygonInputSchema.parse(input);

  // Generate cache key
  const cacheKey = generateCacheKey(validatedInput);

  // Check cache first (TTL: 15 minutes)
  const cached = cache.get<SearchByPolygonOutput>('polygonSearch', cacheKey);
  if (cached !== undefined) {
    return {
      ...cached,
      cached: true,
    };
  }

  // First, get all listings in the general area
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

  // Filter results to only those inside the polygon
  const filteredResults = areaSearchResults.results.filter((listing) => {
    // Extract coordinates from listing (would come from full listing data)
    // For now, we'll need to enhance listings with coordinates
    // This is a stub - in production, each listing would have lat/lon
    const listingPoint: Coordinate = {
      latitude: 0, // TODO: Extract from listing data
      longitude: 0, // TODO: Extract from listing data
    };

    return isPointInPolygon(listingPoint, validatedInput.polygon);
  });

  // Calculate approximate polygon area
  const polygonArea = calculatePolygonArea(validatedInput.polygon);

  const output: SearchByPolygonOutput = {
    results: filteredResults,
    totalCount: filteredResults.length,
    polygonArea,
    searchParams: validatedInput,
    executionTimeMs: Date.now() - startTime,
    cached: false,
  };

  // Cache results for 15 minutes
  cache.set('polygonSearch', cacheKey, output, 900);

  return output;
}

/**
 * Generate deterministic cache key from polygon search params
 */
function generateCacheKey(params: SearchByPolygonInput): string {
  const polygonKey = params.polygon
    .map(p => `${p.latitude.toFixed(4)},${p.longitude.toFixed(4)}`)
    .join(':');

  const parts: string[] = [
    `poly:${polygonKey}`,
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

/**
 * Calculate approximate area of polygon in square miles using Shoelace formula
 * Approximation for small areas (assumes flat Earth)
 */
function calculatePolygonArea(polygon: Coordinate[]): number {
  if (polygon.length < 3) {
    return 0;
  }

  let area = 0;
  const n = polygon.length;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const p1 = polygon[i];
    const p2 = polygon[j];

    if (!p1 || !p2) continue;

    area += p1.longitude * p2.latitude;
    area -= p2.longitude * p1.latitude;
  }

  area = Math.abs(area) / 2;

  // Convert from degrees to square miles (very rough approximation)
  // 1 degree latitude ≈ 69 miles
  // 1 degree longitude ≈ 69 * cos(latitude) miles
  const avgLat = polygon.reduce((sum, p) => sum + p.latitude, 0) / n;
  const latMilesPerDegree = 69;
  const lonMilesPerDegree = 69 * Math.cos((avgLat * Math.PI) / 180);

  return area * latMilesPerDegree * lonMilesPerDegree;
}
