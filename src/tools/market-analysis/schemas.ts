/**
 * Zod validation schemas for market analysis tools
 * Strict runtime validation for all inputs and outputs
 */

import { z } from 'zod';
import { PropertyTypeSchema } from '../../types/listing.js';

/**
 * Time range schema
 */
export const TimeRangeSchema = z.enum(['30days', '90days', '6months', '1year']);

/**
 * Get Market Stats Input Schema
 */
export const GetMarketStatsInputSchema = z.object({
  location: z.string().min(1, 'Location is required'),
  propertyType: PropertyTypeSchema.optional(),
  timeRange: TimeRangeSchema.optional().default('90days'),
});

/**
 * Get Comparable Sales Input Schema
 */
export const GetComparableSalesInputSchema = z.object({
  subjectProperty: z.object({
    beds: z.number().int().nonnegative(),
    baths: z.number().nonnegative(),
    sqft: z.number().positive().optional(),
    yearBuilt: z.number().int().min(1800).max(2100).optional(),
    propertyType: PropertyTypeSchema,
  }),
  subjectLatitude: z.number().min(-90).max(90),
  subjectLongitude: z.number().min(-180).max(180),
  maxDistanceMiles: z.number().positive().max(10).optional().default(3),
  maxResults: z.number().int().positive().max(50).optional().default(10),
});

/**
 * Get Price Trends Input Schema
 */
export const GetPriceTrendsInputSchema = z.object({
  location: z.string().min(1, 'Location is required'),
  propertyType: PropertyTypeSchema.optional(),
  monthsBack: z.number().int().positive().max(36).optional().default(12),
});

/**
 * Get Inventory Levels Input Schema
 */
export const GetInventoryLevelsInputSchema = z.object({
  location: z.string().min(1, 'Location is required'),
  propertyType: PropertyTypeSchema.optional(),
});

/**
 * Get Days on Market Input Schema
 */
export const GetDaysOnMarketInputSchema = z.object({
  location: z.string().min(1, 'Location is required'),
  propertyType: PropertyTypeSchema.optional(),
});

/**
 * Market Stats Output Schema
 */
export const MarketStatsSchema = z.object({
  location: z.string(),
  propertyType: PropertyTypeSchema.optional(),
  timeRange: TimeRangeSchema,
  averagePrice: z.number(),
  medianPrice: z.number(),
  pricePerSqft: z.object({
    average: z.number(),
    median: z.number(),
  }),
  totalListings: z.number().int().nonnegative(),
  listingsByStatus: z.record(z.string(), z.number().int().nonnegative()),
  listingsByType: z.record(z.string(), z.number().int().nonnegative()),
  analysisDate: z.string().datetime(),
});

/**
 * Comparable Sale Output Schema
 */
export const ComparableSaleSchema = z.object({
  listing: z.any(), // ListingDataSchema would create circular dependency
  similarityScore: z.number().int().min(0).max(100),
  distanceMiles: z.number().nonnegative(),
  priceDifference: z.number(),
  factors: z.object({
    bedsBathsMatch: z.boolean(),
    sqftSimilarity: z.number().min(0).max(1),
    ageSimilarity: z.number().min(0).max(1),
    samePropertyType: z.boolean(),
  }),
});

/**
 * Price Trend Point Schema
 */
export const PriceTrendPointSchema = z.object({
  month: z.string(),
  year: z.number().int(),
  averagePrice: z.number(),
  medianPrice: z.number(),
  soldCount: z.number().int().nonnegative(),
  averageDaysOnMarket: z.number().nonnegative(),
});

/**
 * Price Trends Output Schema
 */
export const PriceTrendsSchema = z.object({
  location: z.string(),
  propertyType: PropertyTypeSchema.optional(),
  monthlyData: z.array(PriceTrendPointSchema),
  overallTrend: z.enum(['increasing', 'decreasing', 'stable']),
  percentChange: z.number(),
  analysisDate: z.string().datetime(),
});

/**
 * Inventory Levels Output Schema
 */
export const InventoryLevelsSchema = z.object({
  location: z.string(),
  propertyType: PropertyTypeSchema.optional(),
  activeListings: z.number().int().nonnegative(),
  newListingsLast30Days: z.number().int().nonnegative(),
  pendingListings: z.number().int().nonnegative(),
  soldLast30Days: z.number().int().nonnegative(),
  inventoryByType: z.record(z.string(), z.number().int().nonnegative()),
  monthsOfSupply: z.number().nonnegative(),
  absorptionRate: z.number().nonnegative(),
  analysisDate: z.string().datetime(),
});

/**
 * Days on Market Stats Output Schema
 */
export const DaysOnMarketStatsSchema = z.object({
  location: z.string(),
  propertyType: PropertyTypeSchema.optional(),
  averageDays: z.number().int().nonnegative(),
  medianDays: z.number().int().nonnegative(),
  byPropertyType: z.record(
    z.string(),
    z.object({
      average: z.number().int().nonnegative(),
      median: z.number().int().nonnegative(),
      count: z.number().int().nonnegative(),
    })
  ),
  byPriceRange: z.array(
    z.object({
      min: z.number().nonnegative(),
      max: z.number().positive(),
      averageDays: z.number().int().nonnegative(),
      count: z.number().int().nonnegative(),
    })
  ),
  analysisDate: z.string().datetime(),
});

/**
 * Type guards for runtime validation
 */
export function isValidGetMarketStatsInput(data: unknown): boolean {
  return GetMarketStatsInputSchema.safeParse(data).success;
}

export function isValidGetComparableSalesInput(data: unknown): boolean {
  return GetComparableSalesInputSchema.safeParse(data).success;
}

export function isValidGetPriceTrendsInput(data: unknown): boolean {
  return GetPriceTrendsInputSchema.safeParse(data).success;
}

export function isValidGetInventoryLevelsInput(data: unknown): boolean {
  return GetInventoryLevelsInputSchema.safeParse(data).success;
}

export function isValidGetDaysOnMarketInput(data: unknown): boolean {
  return GetDaysOnMarketInputSchema.safeParse(data).success;
}
