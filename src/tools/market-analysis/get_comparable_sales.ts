/**
 * Get Comparable Sales Tool
 * Finds similar sold properties using similarity scoring algorithm
 */

import type { ListingData, PropertyType, PropertyStatus } from '../../types/listing.js';
import type { ComparableSale, SimilarityCriteria } from './types.js';
import { haversineDistance } from '../../utils/geospatial.js';
import { CacheManager } from '../../cache/cache-manager.js';
import { logger } from '../../utils/logger.js';

/**
 * Input parameters for comparable sales search
 */
export interface GetComparableSalesInput {
  readonly subjectProperty: SimilarityCriteria;
  readonly subjectLatitude: number;
  readonly subjectLongitude: number;
  readonly maxDistanceMiles?: number;
  readonly maxResults?: number;
}

/**
 * Calculate similarity score between two properties
 * Score ranges from 0-100, higher is more similar
 */
function calculateSimilarityScore(
  subject: SimilarityCriteria,
  comp: ListingData,
  distanceMiles: number
): {
  readonly score: number;
  readonly factors: ComparableSale['factors'];
} {
  let score = 0;
  const weights = {
    propertyType: 25,
    bedsBaths: 20,
    sqft: 20,
    age: 15,
    distance: 20,
  };

  // Property type match (25 points)
  const samePropertyType = subject.propertyType === comp.propertyType;
  if (samePropertyType) {
    score += weights.propertyType;
  }

  // Beds/baths match (20 points)
  const bedsBathsMatch = subject.beds === comp.beds && subject.baths === comp.baths;
  if (bedsBathsMatch) {
    score += weights.bedsBaths;
  } else {
    // Partial credit for close matches
    const bedsDiff = Math.abs(subject.beds - comp.beds);
    const bathsDiff = Math.abs(subject.baths - comp.baths);
    const bedsBathsScore = Math.max(0, weights.bedsBaths - (bedsDiff * 5 + bathsDiff * 5));
    score += bedsBathsScore;
  }

  // Square footage similarity (20 points)
  let sqftSimilarity = 0;
  if (subject.sqft !== undefined && comp.sqft !== undefined) {
    const sqftDiffPercent = Math.abs(subject.sqft - comp.sqft) / subject.sqft;
    // Full points if within 10%, declining to 0 at 50% difference
    sqftSimilarity = Math.max(0, 1 - sqftDiffPercent / 0.5);
    score += sqftSimilarity * weights.sqft;
  } else {
    // No sqft data, give partial credit
    sqftSimilarity = 0.5;
    score += sqftSimilarity * weights.sqft;
  }

  // Age similarity (15 points)
  let ageSimilarity = 0;
  if (subject.yearBuilt !== undefined && comp.details?.yearBuilt !== undefined) {
    const ageDiff = Math.abs(subject.yearBuilt - comp.details.yearBuilt);
    // Full points if within 5 years, declining to 0 at 50 years
    ageSimilarity = Math.max(0, 1 - ageDiff / 50);
    score += ageSimilarity * weights.age;
  } else {
    // No age data, give partial credit
    ageSimilarity = 0.5;
    score += ageSimilarity * weights.age;
  }

  // Distance penalty (20 points)
  // Full points if within 0.5 miles, declining to 0 at 5 miles
  const distanceScore = Math.max(0, 1 - distanceMiles / 5);
  score += distanceScore * weights.distance;

  return {
    score: Math.round(score),
    factors: {
      bedsBathsMatch,
      sqftSimilarity: Math.round(sqftSimilarity * 100) / 100,
      ageSimilarity: Math.round(ageSimilarity * 100) / 100,
      samePropertyType,
    },
  };
}

/**
 * Filter listings to only sold properties within time range
 */
function filterSoldListings(
  listings: readonly ListingData[],
  daysBack: number
): readonly ListingData[] {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysBack);

  return listings.filter(listing => {
    if (listing.status !== 'Sold') {
      return false;
    }

    // Check if sold within timeframe
    const scrapedDate = new Date(listing.source.scrapedAt);
    return scrapedDate >= cutoffDate;
  });
}

/**
 * Find comparable sales for a subject property
 * @param listings - Array of all listings (will be filtered to sold only)
 * @param input - Search criteria
 * @param cache - Cache manager
 * @returns Array of comparable sales sorted by similarity score
 */
export function getComparableSales(
  listings: readonly ListingData[],
  input: GetComparableSalesInput,
  cache: CacheManager
): readonly ComparableSale[] {
  const {
    subjectProperty,
    subjectLatitude,
    subjectLongitude,
    maxDistanceMiles = 3,
    maxResults = 10,
  } = input;

  // Generate cache key
  const cacheKey = `comps:${subjectLatitude},${subjectLongitude}:${subjectProperty.beds}bd:${subjectProperty.baths}ba:${subjectProperty.propertyType}`;

  // Check cache (1 hour TTL)
  const cached = cache.get<readonly ComparableSale[]>('marketStats', cacheKey);
  if (cached !== undefined) {
    logger.info('Cache hit for comparable sales', { cacheKey });
    return cached;
  }

  // Filter to sold properties in last 6 months
  const soldListings = filterSoldListings(listings, 180);

  const comparables: ComparableSale[] = [];

  for (const listing of soldListings) {
    // Skip if no coordinates
    if (!listing.location.coordinates) {
      continue;
    }

    // Calculate distance
    const distanceMiles = haversineDistance(
      subjectLatitude,
      subjectLongitude,
      listing.location.coordinates.latitude,
      listing.location.coordinates.longitude
    );

    // Skip if too far
    if (distanceMiles > maxDistanceMiles) {
      continue;
    }

    // Calculate similarity score
    const { score, factors } = calculateSimilarityScore(
      subjectProperty,
      listing,
      distanceMiles
    );

    // Only include if score > 50 (reasonably similar)
    if (score >= 50) {
      comparables.push({
        listing,
        similarityScore: score,
        distanceMiles: Math.round(distanceMiles * 100) / 100,
        priceDifference: listing.price - (subjectProperty.sqft !== undefined && listing.sqft !== undefined
          ? (listing.price / listing.sqft) * subjectProperty.sqft
          : listing.price),
        factors,
      });
    }
  }

  // Sort by similarity score descending
  comparables.sort((a, b) => b.similarityScore - a.similarityScore);

  // Limit results
  const results = comparables.slice(0, maxResults);

  // Cache results
  cache.set('marketStats', cacheKey, results);

  logger.info('Found comparable sales', {
    subjectBeds: subjectProperty.beds,
    subjectBaths: subjectProperty.baths,
    comparablesFound: results.length,
  });

  return results;
}
