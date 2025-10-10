/**
 * Get Price Trends Tool
 * Analyzes price trends over time using monthly aggregation
 */

import type { ListingData, PropertyType } from '../../types/listing.js';
import type { PriceTrends, PriceTrendPoint } from './types.js';
import { average, median, determineTrend, percentageChange } from './statistics.js';
import { CacheManager } from '../../cache/cache-manager.js';
import { logger } from '../../utils/logger.js';

/**
 * Input parameters for price trends analysis
 */
export interface GetPriceTrendsInput {
  readonly location: string;
  readonly propertyType?: PropertyType;
  readonly monthsBack?: number;
}

/**
 * Group listings by month
 */
interface MonthKey {
  readonly month: string;
  readonly year: number;
}

function getMonthKey(date: Date): MonthKey {
  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];
  return {
    month: monthNames[date.getMonth()] ?? 'Jan',
    year: date.getFullYear(),
  };
}

function groupByMonth(listings: readonly ListingData[]): Map<string, ListingData[]> {
  const groups = new Map<string, ListingData[]>();

  for (const listing of listings) {
    // Use scraped date as proxy for sold date
    const date = new Date(listing.source.scrapedAt);
    const { month, year } = getMonthKey(date);
    const key = `${year}-${month}`;

    const existing = groups.get(key);
    if (existing !== undefined) {
      existing.push(listing);
    } else {
      groups.set(key, [listing]);
    }
  }

  return groups;
}

/**
 * Calculate average days on market from listings
 */
function calculateAverageDaysOnMarket(listings: readonly ListingData[]): number {
  const daysOnMarketValues = listings
    .filter(l => l.daysOnMarket !== undefined)
    .map(l => l.daysOnMarket ?? 0);

  if (daysOnMarketValues.length === 0) {
    return 0;
  }

  return Math.round(average(daysOnMarketValues));
}

/**
 * Analyze price trends over time
 * @param listings - Array of sold listings
 * @param input - Filter parameters
 * @param cache - Cache manager
 * @returns Price trend analysis with monthly data points
 */
export function getPriceTrends(
  listings: readonly ListingData[],
  input: GetPriceTrendsInput,
  cache: CacheManager
): PriceTrends {
  const { location, propertyType, monthsBack = 12 } = input;

  // Generate cache key
  const cacheKey = `trends:${location}:${propertyType ?? 'all'}:${monthsBack}mo`;

  // Check cache (1 hour TTL)
  const cached = cache.get<PriceTrends>('marketStats', cacheKey);
  if (cached !== undefined) {
    logger.info('Cache hit for price trends', { cacheKey });
    return cached;
  }

  // Filter to sold properties
  let filtered = listings.filter(l => l.status === 'Sold');

  // Filter by property type if specified
  if (propertyType !== undefined) {
    filtered = filtered.filter(l => l.propertyType === propertyType);
  }

  // Filter by time range
  const cutoffDate = new Date();
  cutoffDate.setMonth(cutoffDate.getMonth() - monthsBack);
  filtered = filtered.filter(l => {
    const scrapedDate = new Date(l.source.scrapedAt);
    return scrapedDate >= cutoffDate;
  });

  // Group by month
  const monthlyGroups = groupByMonth(filtered);

  // Calculate monthly statistics
  const monthlyData: PriceTrendPoint[] = [];
  const sortedKeys = Array.from(monthlyGroups.keys()).sort();

  for (const key of sortedKeys) {
    const monthListings = monthlyGroups.get(key);
    if (monthListings === undefined || monthListings.length === 0) {
      continue;
    }

    const prices = monthListings.map(l => l.price);
    const [, monthStr] = key.split('-') as [string, string];

    // Parse year from key
    const yearMatch = key.match(/^(\d{4})-/);
    const year = yearMatch !== null ? Number.parseInt(yearMatch[1] ?? '0', 10) : 0;

    monthlyData.push({
      month: monthStr,
      year,
      averagePrice: Math.round(average(prices)),
      medianPrice: Math.round(median(prices)),
      soldCount: monthListings.length,
      averageDaysOnMarket: calculateAverageDaysOnMarket(monthListings),
    });
  }

  // Calculate overall trend
  const avgPrices = monthlyData.map(d => d.averagePrice);
  const overallTrend = determineTrend(avgPrices);

  // Calculate percent change (first to last month)
  let percentChange = 0;
  if (monthlyData.length >= 2) {
    const firstMonth = monthlyData[0];
    const lastMonth = monthlyData[monthlyData.length - 1];
    if (firstMonth !== undefined && lastMonth !== undefined) {
      percentChange = Math.round(
        percentageChange(firstMonth.averagePrice, lastMonth.averagePrice) * 100
      ) / 100;
    }
  }

  const results: PriceTrends = {
    location,
    monthlyData,
    overallTrend,
    percentChange,
    analysisDate: new Date().toISOString(),
    ...(propertyType !== undefined ? { propertyType } : {}),
  };

  // Cache results
  cache.set('marketStats', cacheKey, results);

  logger.info('Calculated price trends', {
    location,
    propertyType: propertyType ?? 'all',
    monthsAnalyzed: monthlyData.length,
    trend: overallTrend,
  });

  return results;
}
