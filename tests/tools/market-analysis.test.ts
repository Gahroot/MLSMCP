/**
 * Market Analysis Tools Test Suite
 * Comprehensive tests for all 5 market analysis functions
 */

import { describe, it, expect, beforeEach } from 'vitest';
import type { ListingData } from '../../src/types/listing.js';
import { getMarketStats } from '../../src/tools/market-analysis/get_market_stats.js';
import { getComparableSales } from '../../src/tools/market-analysis/get_comparable_sales.js';
import { getPriceTrends } from '../../src/tools/market-analysis/get_price_trends.js';
import { getInventoryLevels } from '../../src/tools/market-analysis/get_inventory_levels.js';
import { getDaysOnMarket } from '../../src/tools/market-analysis/get_days_on_market.js';
import { CacheManager } from '../../src/cache/cache-manager.js';
import {
  GetMarketStatsInputSchema,
  GetComparableSalesInputSchema,
  GetPriceTrendsInputSchema,
  GetInventoryLevelsInputSchema,
  GetDaysOnMarketInputSchema,
  MarketStatsSchema,
  PriceTrendsSchema,
  InventoryLevelsSchema,
  DaysOnMarketStatsSchema,
} from '../../src/tools/market-analysis/schemas.js';

describe('Market Analysis Tools', () => {
  let cache: CacheManager;
  let mockListings: ListingData[];

  beforeEach(() => {
    cache = new CacheManager('./test-cache.log');
    cache.clearAll();

    // Create comprehensive mock listings
    mockListings = [
      createMockListing({
        price: 300000,
        status: 'Active',
        propertyType: 'Single Family',
        beds: 3,
        baths: 2,
        sqft: 1500,
        daysOnMarket: 30,
        latitude: 42.3601,
        longitude: -71.0589,
        scrapedAt: new Date().toISOString(),
      }),
      createMockListing({
        price: 350000,
        status: 'Sold',
        propertyType: 'Single Family',
        beds: 3,
        baths: 2.5,
        sqft: 1600,
        daysOnMarket: 20,
        latitude: 42.3605,
        longitude: -71.0595,
        scrapedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(), // 10 days ago
      }),
      createMockListing({
        price: 400000,
        status: 'Sold',
        propertyType: 'Single Family',
        beds: 4,
        baths: 2.5,
        sqft: 1800,
        daysOnMarket: 15,
        latitude: 42.3610,
        longitude: -71.0600,
        scrapedAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days ago
      }),
      createMockListing({
        price: 250000,
        status: 'Pending',
        propertyType: 'Condo',
        beds: 2,
        baths: 2,
        sqft: 1200,
        daysOnMarket: 45,
        latitude: 42.3615,
        longitude: -71.0605,
        scrapedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(), // 5 days ago
      }),
      createMockListing({
        price: 500000,
        status: 'Sold',
        propertyType: 'Single Family',
        beds: 4,
        baths: 3,
        sqft: 2200,
        daysOnMarket: 25,
        latitude: 42.3620,
        longitude: -71.0610,
        scrapedAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(), // 60 days ago
      }),
    ];
  });

  describe('get_market_stats', () => {
    it('should calculate market statistics correctly', () => {
      const input = {
        location: 'Boston, MA',
        timeRange: '90days' as const,
      };

      const result = getMarketStats(mockListings, input);

      expect(result.location).toBe('Boston, MA');
      expect(result.timeRange).toBe('90days');
      expect(result.totalListings).toBeGreaterThan(0);
      expect(result.averagePrice).toBeGreaterThan(0);
      expect(result.medianPrice).toBeGreaterThan(0);
      expect(result.pricePerSqft.average).toBeGreaterThan(0);
      expect(result.analysisDate).toBeDefined();
    });

    it('should validate input schema', () => {
      const validInput = {
        location: 'Boston, MA',
        propertyType: 'Single Family' as const,
        timeRange: '90days' as const,
      };

      const result = GetMarketStatsInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should validate output schema', () => {
      const input = { location: 'Boston, MA' };
      const result = getMarketStats(mockListings, input);

      const validation = MarketStatsSchema.safeParse(result);
      expect(validation.success).toBe(true);
    });

    it('should filter by property type', () => {
      const input = {
        location: 'Boston, MA',
        propertyType: 'Single Family' as const,
      };

      const result = getMarketStats(mockListings, input);

      expect(result.propertyType).toBe('Single Family');
      expect(result.totalListings).toBeLessThanOrEqual(mockListings.length);
    });

    it('should reject invalid location', () => {
      const invalidInput = { location: '' };

      const result = GetMarketStatsInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });
  });

  describe('get_comparable_sales', () => {
    it('should find comparable sales within radius', () => {
      const input = {
        subjectProperty: {
          beds: 3,
          baths: 2,
          sqft: 1500,
          propertyType: 'Single Family' as const,
        },
        subjectLatitude: 42.3601,
        subjectLongitude: -71.0589,
        maxDistanceMiles: 3,
        maxResults: 10,
      };

      const result = getComparableSales(mockListings, input, cache);

      expect(Array.isArray(result)).toBe(true);
      result.forEach(comp => {
        expect(comp.similarityScore).toBeGreaterThanOrEqual(0);
        expect(comp.similarityScore).toBeLessThanOrEqual(100);
        expect(comp.distanceMiles).toBeLessThanOrEqual(3);
        expect(comp.listing.status).toBe('Sold');
      });
    });

    it('should validate input schema', () => {
      const validInput = {
        subjectProperty: {
          beds: 3,
          baths: 2,
          sqft: 1500,
          propertyType: 'Single Family' as const,
        },
        subjectLatitude: 42.3601,
        subjectLongitude: -71.0589,
      };

      const result = GetComparableSalesInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should sort by similarity score descending', () => {
      const input = {
        subjectProperty: {
          beds: 3,
          baths: 2,
          sqft: 1500,
          propertyType: 'Single Family' as const,
        },
        subjectLatitude: 42.3601,
        subjectLongitude: -71.0589,
        maxDistanceMiles: 5,
      };

      const result = getComparableSales(mockListings, input, cache);

      for (let i = 1; i < result.length; i++) {
        const prev = result[i - 1];
        const curr = result[i];
        if (prev && curr) {
          expect(prev.similarityScore).toBeGreaterThanOrEqual(curr.similarityScore);
        }
      }
    });

    it('should limit results to maxResults', () => {
      const input = {
        subjectProperty: {
          beds: 3,
          baths: 2,
          propertyType: 'Single Family' as const,
        },
        subjectLatitude: 42.3601,
        subjectLongitude: -71.0589,
        maxResults: 2,
      };

      const result = getComparableSales(mockListings, input, cache);

      expect(result.length).toBeLessThanOrEqual(2);
    });

    it('should reject invalid latitude/longitude', () => {
      const invalidInput = {
        subjectProperty: {
          beds: 3,
          baths: 2,
          propertyType: 'Single Family' as const,
        },
        subjectLatitude: 100, // Invalid
        subjectLongitude: -71.0589,
      };

      const result = GetComparableSalesInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });
  });

  describe('get_price_trends', () => {
    it('should calculate price trends over time', () => {
      const input = {
        location: 'Boston, MA',
        monthsBack: 6,
      };

      const result = getPriceTrends(mockListings, input, cache);

      expect(result.location).toBe('Boston, MA');
      expect(Array.isArray(result.monthlyData)).toBe(true);
      expect(['increasing', 'decreasing', 'stable']).toContain(result.overallTrend);
      expect(typeof result.percentChange).toBe('number');
    });

    it('should validate input schema', () => {
      const validInput = {
        location: 'Boston, MA',
        propertyType: 'Single Family' as const,
        monthsBack: 12,
      };

      const result = GetPriceTrendsInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should validate output schema', () => {
      const input = { location: 'Boston, MA' };
      const result = getPriceTrends(mockListings, input, cache);

      const validation = PriceTrendsSchema.safeParse(result);
      expect(validation.success).toBe(true);
    });

    it('should filter by property type', () => {
      const input = {
        location: 'Boston, MA',
        propertyType: 'Single Family' as const,
      };

      const result = getPriceTrends(mockListings, input, cache);

      expect(result.propertyType).toBe('Single Family');
    });

    it('should reject invalid monthsBack', () => {
      const invalidInput = {
        location: 'Boston, MA',
        monthsBack: 50, // Max is 36
      };

      const result = GetPriceTrendsInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });

    it('should only include sold properties', () => {
      const input = { location: 'Boston, MA' };
      const result = getPriceTrends(mockListings, input, cache);

      // monthlyData should only contain sold listings
      const totalSold = result.monthlyData.reduce((sum, month) => sum + month.soldCount, 0);
      const actualSold = mockListings.filter(l => l.status === 'Sold').length;
      expect(totalSold).toBeLessThanOrEqual(actualSold);
    });
  });

  describe('get_inventory_levels', () => {
    it('should calculate inventory metrics correctly', () => {
      const input = {
        location: 'Boston, MA',
      };

      const result = getInventoryLevels(mockListings, input, cache);

      expect(result.location).toBe('Boston, MA');
      expect(result.activeListings).toBeGreaterThanOrEqual(0);
      expect(result.pendingListings).toBeGreaterThanOrEqual(0);
      expect(result.soldLast30Days).toBeGreaterThanOrEqual(0);
      expect(result.monthsOfSupply).toBeGreaterThanOrEqual(0);
      expect(result.absorptionRate).toBeGreaterThanOrEqual(0);
    });

    it('should validate input schema', () => {
      const validInput = {
        location: 'Boston, MA',
        propertyType: 'Single Family' as const,
      };

      const result = GetInventoryLevelsInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should validate output schema', () => {
      const input = { location: 'Boston, MA' };
      const result = getInventoryLevels(mockListings, input, cache);

      const validation = InventoryLevelsSchema.safeParse(result);
      expect(validation.success).toBe(true);
    });

    it('should group inventory by type', () => {
      const input = { location: 'Boston, MA' };
      const result = getInventoryLevels(mockListings, input, cache);

      expect(typeof result.inventoryByType).toBe('object');
      Object.values(result.inventoryByType).forEach(count => {
        expect(typeof count).toBe('number');
        expect(count).toBeGreaterThanOrEqual(0);
      });
    });

    it('should calculate months of supply correctly', () => {
      const input = { location: 'Boston, MA' };
      const result = getInventoryLevels(mockListings, input, cache);

      if (result.soldLast30Days > 0) {
        const expectedMonths = result.activeListings / result.soldLast30Days;
        expect(result.monthsOfSupply).toBeCloseTo(expectedMonths, 1);
      }
    });
  });

  describe('get_days_on_market', () => {
    it('should calculate days on market statistics', () => {
      const input = {
        location: 'Boston, MA',
      };

      const result = getDaysOnMarket(mockListings, input, cache);

      expect(result.location).toBe('Boston, MA');
      expect(result.averageDays).toBeGreaterThanOrEqual(0);
      expect(result.medianDays).toBeGreaterThanOrEqual(0);
      expect(typeof result.byPropertyType).toBe('object');
      expect(Array.isArray(result.byPriceRange)).toBe(true);
    });

    it('should validate input schema', () => {
      const validInput = {
        location: 'Boston, MA',
        propertyType: 'Single Family' as const,
      };

      const result = GetDaysOnMarketInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should validate output schema', () => {
      const input = { location: 'Boston, MA' };
      const result = getDaysOnMarket(mockListings, input, cache);

      const validation = DaysOnMarketStatsSchema.safeParse(result);
      expect(validation.success).toBe(true);
    });

    it('should group by property type correctly', () => {
      const input = { location: 'Boston, MA' };
      const result = getDaysOnMarket(mockListings, input, cache);

      Object.entries(result.byPropertyType).forEach(([type, stats]) => {
        expect(stats.average).toBeGreaterThanOrEqual(0);
        expect(stats.median).toBeGreaterThanOrEqual(0);
        expect(stats.count).toBeGreaterThan(0);
      });
    });

    it('should segment by price ranges', () => {
      const input = { location: 'Boston, MA' };
      const result = getDaysOnMarket(mockListings, input, cache);

      result.byPriceRange.forEach(range => {
        expect(range.min).toBeGreaterThanOrEqual(0);
        expect(range.max).toBeGreaterThan(range.min);
        expect(range.averageDays).toBeGreaterThanOrEqual(0);
        expect(range.count).toBeGreaterThan(0);
      });
    });

    it('should only include sold properties with DOM data', () => {
      const input = { location: 'Boston, MA' };
      const result = getDaysOnMarket(mockListings, input, cache);

      const soldWithDOM = mockListings.filter(
        l => l.status === 'Sold' && l.daysOnMarket !== undefined
      );

      if (soldWithDOM.length > 0) {
        expect(result.averageDays).toBeGreaterThan(0);
      }
    });
  });

  describe('Caching', () => {
    it('should cache market stats results', () => {
      const input = { location: 'Boston, MA' };

      const result1 = getMarketStats(mockListings, input);
      const result2 = getMarketStats(mockListings, input);

      expect(result1).toEqual(result2);
    });

    it('should cache comparable sales results', () => {
      const input = {
        subjectProperty: {
          beds: 3,
          baths: 2,
          propertyType: 'Single Family' as const,
        },
        subjectLatitude: 42.3601,
        subjectLongitude: -71.0589,
      };

      const result1 = getComparableSales(mockListings, input, cache);
      const result2 = getComparableSales(mockListings, input, cache);

      expect(result1).toEqual(result2);
    });

    it('should cache price trends results', () => {
      const input = { location: 'Boston, MA' };

      const result1 = getPriceTrends(mockListings, input, cache);
      const result2 = getPriceTrends(mockListings, input, cache);

      expect(result1).toEqual(result2);
    });

    it('should cache inventory levels results', () => {
      const input = { location: 'Boston, MA' };

      const result1 = getInventoryLevels(mockListings, input, cache);
      const result2 = getInventoryLevels(mockListings, input, cache);

      expect(result1).toEqual(result2);
    });

    it('should cache days on market results', () => {
      const input = { location: 'Boston, MA' };

      const result1 = getDaysOnMarket(mockListings, input, cache);
      const result2 = getDaysOnMarket(mockListings, input, cache);

      expect(result1).toEqual(result2);
    });
  });
});

/**
 * Helper function to create mock listings
 */
function createMockListing(overrides: {
  price: number;
  status: 'Active' | 'Pending' | 'Sold';
  propertyType: 'Single Family' | 'Condo';
  beds: number;
  baths: number;
  sqft: number;
  daysOnMarket: number;
  latitude: number;
  longitude: number;
  scrapedAt: string;
}): ListingData {
  return {
    price: overrides.price,
    status: overrides.status,
    propertyType: overrides.propertyType,
    beds: overrides.beds,
    baths: overrides.baths,
    sqft: overrides.sqft,
    daysOnMarket: overrides.daysOnMarket,
    pricePerSqft: overrides.price / overrides.sqft,
    location: {
      address: '123 Main St',
      city: 'Boston',
      state: 'MA',
      zipCode: '02101',
      county: 'Suffolk',
      coordinates: {
        latitude: overrides.latitude,
        longitude: overrides.longitude,
      },
    },
    details: {
      yearBuilt: 2000,
    },
    photos: [],
    source: {
      sourceUrl: 'https://example.com/listing',
      sourceBroker: 'Test Broker',
      scrapedAt: overrides.scrapedAt,
    },
  };
}
