/**
 * Get Market Statistics Tool
 * Aggregates listing data to calculate market-level statistics
 */

import type { ListingData, PropertyType } from '../../types/listing.js';
import type { MarketStats, TimeRange } from './types.js';
import { average, median, groupBy, countBy } from './statistics.js';

/**
 * Input parameters for market stats
 */
export interface GetMarketStatsInput {
  readonly location: string;
  readonly propertyType?: PropertyType;
  readonly timeRange?: TimeRange;
}

/**
 * Calculate days threshold from time range
 */
function getTimeRangeDays(timeRange: TimeRange): number {
  const ranges: Record<TimeRange, number> = {
    '30days': 30,
    '90days': 90,
    '6months': 180,
    '1year': 365,
  };
  return ranges[timeRange];
}

/**
 * Filter listings by time range
 */
function filterByTimeRange(
  listings: readonly ListingData[],
  timeRange: TimeRange
): readonly ListingData[] {
  const daysThreshold = getTimeRangeDays(timeRange);
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysThreshold);

  return listings.filter(listing => {
    const scrapedDate = new Date(listing.source.scrapedAt);
    return scrapedDate >= cutoffDate;
  });
}

/**
 * Get market statistics from listing data
 * @param listings - Array of listing data to analyze
 * @param input - Filter parameters
 * @returns Aggregated market statistics
 */
export function getMarketStats(
  listings: readonly ListingData[],
  input: GetMarketStatsInput
): MarketStats {
  const { location, propertyType, timeRange = '90days' } = input;

  let filtered = listings;

  if (timeRange) {
    filtered = filterByTimeRange(filtered, timeRange);
  }

  if (propertyType) {
    filtered = filtered.filter(l => l.propertyType === propertyType);
  }

  const prices = filtered.map(l => l.price);
  const pricesPerSqft = filtered
    .filter(l => l.pricePerSqft !== undefined)
    .map(l => l.pricePerSqft ?? 0);

  const listingsByStatus = filtered.reduce((acc, listing) => {
    const status = listing.status;
    acc[status] = (acc[status] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const listingsByType = filtered.reduce((acc, listing) => {
    const type = listing.propertyType;
    acc[type] = (acc[type] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const result: MarketStats = {
    location,
    timeRange,
    averagePrice: average(prices),
    medianPrice: median(prices),
    pricePerSqft: {
      average: average(pricesPerSqft),
      median: median(pricesPerSqft),
    },
    totalListings: filtered.length,
    listingsByStatus: listingsByStatus as Record<import('../../types/listing.js').PropertyStatus, number>,
    listingsByType: listingsByType as Record<PropertyType, number>,
    analysisDate: new Date().toISOString(),
    ...(propertyType !== undefined ? { propertyType } : {}),
  };

  return result;
}
