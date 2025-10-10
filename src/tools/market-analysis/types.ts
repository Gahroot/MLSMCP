/**
 * Type definitions for market analysis tools
 * Strict TypeScript with readonly modifiers for immutability
 */

import type { PropertyType, PropertyStatus, ListingData } from '../../types/listing.js';

/**
 * Time range options for analysis
 */
export type TimeRange = '30days' | '90days' | '6months' | '1year';

/**
 * Market statistics aggregated from listings
 */
export interface MarketStats {
  readonly location: string;
  readonly propertyType?: PropertyType;
  readonly timeRange: TimeRange;
  readonly averagePrice: number;
  readonly medianPrice: number;
  readonly pricePerSqft: {
    readonly average: number;
    readonly median: number;
  };
  readonly totalListings: number;
  readonly listingsByStatus: Readonly<Record<PropertyStatus, number>>;
  readonly listingsByType: Readonly<Record<PropertyType, number>>;
  readonly analysisDate: string;
}

/**
 * Comparable sale with similarity scoring
 */
export interface ComparableSale {
  readonly listing: ListingData;
  readonly similarityScore: number;
  readonly distanceMiles: number;
  readonly priceDifference: number;
  readonly factors: {
    readonly bedsBathsMatch: boolean;
    readonly sqftSimilarity: number;
    readonly ageSimilarity: number;
    readonly samePropertyType: boolean;
  };
}

/**
 * Price trend data point
 */
export interface PriceTrendPoint {
  readonly month: string;
  readonly year: number;
  readonly averagePrice: number;
  readonly medianPrice: number;
  readonly soldCount: number;
  readonly averageDaysOnMarket: number;
}

/**
 * Price trends over time
 */
export interface PriceTrends {
  readonly location: string;
  readonly propertyType?: PropertyType;
  readonly monthlyData: readonly PriceTrendPoint[];
  readonly overallTrend: 'increasing' | 'decreasing' | 'stable';
  readonly percentChange: number;
  readonly analysisDate: string;
}

/**
 * Inventory level statistics
 */
export interface InventoryLevels {
  readonly location: string;
  readonly propertyType?: PropertyType;
  readonly activeListings: number;
  readonly newListingsLast30Days: number;
  readonly pendingListings: number;
  readonly soldLast30Days: number;
  readonly inventoryByType: Readonly<Record<PropertyType, number>>;
  readonly monthsOfSupply: number;
  readonly absorptionRate: number;
  readonly analysisDate: string;
}

/**
 * Days on market statistics
 */
export interface DaysOnMarketStats {
  readonly location: string;
  readonly propertyType?: PropertyType;
  readonly averageDays: number;
  readonly medianDays: number;
  readonly byPropertyType: Readonly<Record<PropertyType, {
    readonly average: number;
    readonly median: number;
    readonly count: number;
  }>>;
  readonly byPriceRange: readonly {
    readonly min: number;
    readonly max: number;
    readonly averageDays: number;
    readonly count: number;
  }[];
  readonly analysisDate: string;
}

/**
 * Similarity criteria for comparable sales
 */
export interface SimilarityCriteria {
  readonly beds: number;
  readonly baths: number;
  readonly sqft?: number;
  readonly yearBuilt?: number;
  readonly propertyType: PropertyType;
}
