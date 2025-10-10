/**
 * Get Days on Market Statistics Tool
 * Analyzes average time properties spend on market
 */

import type { ListingData, PropertyType } from '../../types/listing.js';
import type { DaysOnMarketStats } from './types.js';
import { average, median, groupBy } from './statistics.js';
import { CacheManager } from '../../cache/cache-manager.js';
import { logger } from '../../utils/logger.js';

/**
 * Input parameters for days on market analysis
 */
export interface GetDaysOnMarketInput {
  readonly location: string;
  readonly propertyType?: PropertyType;
}

/**
 * Price range for segmentation
 */
interface PriceRange {
  readonly min: number;
  readonly max: number;
}

/**
 * Calculate days on market by property type
 */
function calculateByPropertyType(
  listings: readonly ListingData[]
): Readonly<Record<PropertyType, {
  readonly average: number;
  readonly median: number;
  readonly count: number;
}>> {
  const groups = groupBy(listings, l => l.propertyType);

  const result: Record<string, {
    average: number;
    median: number;
    count: number;
  }> = {};

  for (const [type, items] of Object.entries(groups)) {
    const daysValues = items
      .filter(l => l.daysOnMarket !== undefined)
      .map(l => l.daysOnMarket ?? 0);

    if (daysValues.length === 0) {
      continue;
    }

    result[type] = {
      average: Math.round(average(daysValues)),
      median: Math.round(median(daysValues)),
      count: items.length,
    };
  }

  return result as Record<PropertyType, {
    average: number;
    median: number;
    count: number;
  }>;
}

/**
 * Determine price ranges based on data distribution
 */
function determinePriceRanges(listings: readonly ListingData[]): readonly PriceRange[] {
  const prices = listings.map(l => l.price).sort((a, b) => a - b);

  if (prices.length === 0) {
    return [];
  }

  const min = prices[0] ?? 0;
  const max = prices[prices.length - 1] ?? 0;

  // Create 4 quartile-based ranges
  const q1 = Math.round((max - min) * 0.25 + min);
  const q2 = Math.round((max - min) * 0.5 + min);
  const q3 = Math.round((max - min) * 0.75 + min);

  return [
    { min: 0, max: q1 },
    { min: q1 + 1, max: q2 },
    { min: q2 + 1, max: q3 },
    { min: q3 + 1, max: Number.POSITIVE_INFINITY },
  ];
}

/**
 * Calculate days on market by price range
 */
function calculateByPriceRange(
  listings: readonly ListingData[],
  ranges: readonly PriceRange[]
): readonly {
  readonly min: number;
  readonly max: number;
  readonly averageDays: number;
  readonly count: number;
}[] {
  return ranges.map(range => {
    const inRange = listings.filter(
      l => l.price >= range.min && l.price <= range.max
    );

    const daysValues = inRange
      .filter(l => l.daysOnMarket !== undefined)
      .map(l => l.daysOnMarket ?? 0);

    return {
      min: range.min,
      max: range.max === Number.POSITIVE_INFINITY ? range.max : range.max,
      averageDays: daysValues.length > 0 ? Math.round(average(daysValues)) : 0,
      count: inRange.length,
    };
  }).filter(r => r.count > 0);
}

/**
 * Get days on market statistics
 * @param listings - Array of sold listings
 * @param input - Filter parameters
 * @param cache - Cache manager
 * @returns Days on market analysis
 */
export function getDaysOnMarket(
  listings: readonly ListingData[],
  input: GetDaysOnMarketInput,
  cache: CacheManager
): DaysOnMarketStats {
  const { location, propertyType } = input;

  // Generate cache key
  const cacheKey = `dom:${location}:${propertyType ?? 'all'}`;

  // Check cache (1 hour TTL)
  const cached = cache.get<DaysOnMarketStats>('marketStats', cacheKey);
  if (cached !== undefined) {
    logger.info('Cache hit for days on market', { cacheKey });
    return cached;
  }

  // Filter to sold properties only
  let filtered = listings.filter(l => l.status === 'Sold');

  // Filter by property type if specified
  if (propertyType !== undefined) {
    filtered = filtered.filter(l => l.propertyType === propertyType);
  }

  // Filter to only listings with daysOnMarket data
  const withDaysOnMarket = filtered.filter(l => l.daysOnMarket !== undefined);

  if (withDaysOnMarket.length === 0) {
    const emptyResult: DaysOnMarketStats = {
      location,
      averageDays: 0,
      medianDays: 0,
      byPropertyType: {} as Record<PropertyType, {
        average: number;
        median: number;
        count: number;
      }>,
      byPriceRange: [],
      analysisDate: new Date().toISOString(),
      ...(propertyType !== undefined ? { propertyType } : {}),
    };

    logger.warn('No days on market data available', { location, propertyType });
    return emptyResult;
  }

  // Calculate overall statistics
  const allDays = withDaysOnMarket.map(l => l.daysOnMarket ?? 0);
  const averageDays = Math.round(average(allDays));
  const medianDays = Math.round(median(allDays));

  // Calculate by property type
  const byPropertyType = calculateByPropertyType(filtered);

  // Calculate by price range
  const priceRanges = determinePriceRanges(filtered);
  const byPriceRange = calculateByPriceRange(filtered, priceRanges);

  const results: DaysOnMarketStats = {
    location,
    averageDays,
    medianDays,
    byPropertyType,
    byPriceRange,
    analysisDate: new Date().toISOString(),
    ...(propertyType !== undefined ? { propertyType } : {}),
  };

  // Cache results
  cache.set('marketStats', cacheKey, results);

  logger.info('Calculated days on market', {
    location,
    propertyType: propertyType ?? 'all',
    averageDays,
    medianDays,
    sampleSize: withDaysOnMarket.length,
  });

  return results;
}
