/**
 * Get Inventory Levels Tool
 * Calculates current inventory statistics and market health metrics
 */

import type { ListingData, PropertyType, PropertyStatus } from '../../types/listing.js';
import type { InventoryLevels } from './types.js';
import { groupBy } from './statistics.js';
import { CacheManager } from '../../cache/cache-manager.js';
import { logger } from '../../utils/logger.js';

/**
 * Input parameters for inventory analysis
 */
export interface GetInventoryLevelsInput {
  readonly location: string;
  readonly propertyType?: PropertyType;
}

/**
 * Count listings by status
 */
function countByStatus(
  listings: readonly ListingData[],
  status: PropertyStatus
): number {
  return listings.filter(l => l.status === status).length;
}

/**
 * Count new listings in last N days
 */
function countNewListings(listings: readonly ListingData[], days: number): number {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);

  return listings.filter(l => {
    const scrapedDate = new Date(l.source.scrapedAt);
    return scrapedDate >= cutoffDate;
  }).length;
}

/**
 * Count sold listings in last N days
 */
function countSoldInPeriod(listings: readonly ListingData[], days: number): number {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);

  return listings.filter(l => {
    if (l.status !== 'Sold') {
      return false;
    }
    const scrapedDate = new Date(l.source.scrapedAt);
    return scrapedDate >= cutoffDate;
  }).length;
}

/**
 * Group inventory by property type
 */
function groupInventoryByType(
  listings: readonly ListingData[]
): Readonly<Record<PropertyType, number>> {
  const activeListings = listings.filter(l => l.status === 'Active');

  const groups = groupBy(activeListings, l => l.propertyType);

  const result: Record<string, number> = {};
  for (const [type, items] of Object.entries(groups)) {
    result[type] = items.length;
  }

  return result as Record<PropertyType, number>;
}

/**
 * Calculate months of supply
 * Months of supply = Active listings / Average monthly sales
 */
function calculateMonthsOfSupply(
  activeCount: number,
  soldLast30Days: number
): number {
  if (soldLast30Days === 0) {
    return Number.POSITIVE_INFINITY;
  }

  const monthlyAbsorptionRate = soldLast30Days;
  const monthsOfSupply = activeCount / monthlyAbsorptionRate;

  return Math.round(monthsOfSupply * 10) / 10;
}

/**
 * Calculate absorption rate
 * Absorption rate = (Sold in period / Active inventory) * 100
 * Higher = faster market (seller's market)
 */
function calculateAbsorptionRate(
  activeCount: number,
  soldLast30Days: number
): number {
  if (activeCount === 0) {
    return 0;
  }

  const absorptionRate = (soldLast30Days / activeCount) * 100;
  return Math.round(absorptionRate * 10) / 10;
}

/**
 * Get current inventory levels and market health metrics
 * @param listings - Array of all listings
 * @param input - Filter parameters
 * @param cache - Cache manager
 * @returns Inventory statistics
 */
export function getInventoryLevels(
  listings: readonly ListingData[],
  input: GetInventoryLevelsInput,
  cache: CacheManager
): InventoryLevels {
  const { location, propertyType } = input;

  // Generate cache key
  const cacheKey = `inventory:${location}:${propertyType ?? 'all'}`;

  // Check cache (1 hour TTL)
  const cached = cache.get<InventoryLevels>('marketStats', cacheKey);
  if (cached !== undefined) {
    logger.info('Cache hit for inventory levels', { cacheKey });
    return cached;
  }

  // Filter by property type if specified
  let filtered = listings;
  if (propertyType !== undefined) {
    filtered = filtered.filter(l => l.propertyType === propertyType);
  }

  // Calculate metrics
  const activeListings = countByStatus(filtered, 'Active');
  const pendingListings = countByStatus(filtered, 'Pending');
  const newListingsLast30Days = countNewListings(filtered, 30);
  const soldLast30Days = countSoldInPeriod(filtered, 30);

  const inventoryByType = groupInventoryByType(filtered);

  const monthsOfSupply = calculateMonthsOfSupply(activeListings, soldLast30Days);
  const absorptionRate = calculateAbsorptionRate(activeListings, soldLast30Days);

  const results: InventoryLevels = {
    location,
    activeListings,
    newListingsLast30Days,
    pendingListings,
    soldLast30Days,
    inventoryByType,
    monthsOfSupply,
    absorptionRate,
    analysisDate: new Date().toISOString(),
    ...(propertyType !== undefined ? { propertyType } : {}),
  };

  // Cache results
  cache.set('marketStats', cacheKey, results);

  logger.info('Calculated inventory levels', {
    location,
    propertyType: propertyType ?? 'all',
    activeListings,
    monthsOfSupply,
    absorptionRate,
  });

  return results;
}
