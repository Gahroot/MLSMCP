/**
 * MCP Tool Input/Output Type Definitions
 */

import { z } from 'zod';
import type { ListingData, ListingSearchResult, PropertyType, PropertyStatus } from './listing.js';
import { PropertyTypeSchema, PropertyStatusSchema, ListingDataSchema, ListingSearchResultSchema } from './listing.js';

/**
 * Tool 1: Search Listings
 */
export interface SearchListingsInput {
  readonly city: string;
  readonly state: string;
  readonly minPrice?: number;
  readonly maxPrice?: number;
  readonly beds?: number;
  readonly baths?: number;
  readonly propertyType?: PropertyType;
  readonly status?: PropertyStatus;
  readonly limit?: number;
}

export interface SearchListingsOutput {
  readonly results: readonly ListingSearchResult[];
  readonly totalCount: number;
  readonly searchParams: SearchListingsInput;
  readonly executionTime: number;
}

/**
 * Tool 2: Get Listing Details
 */
export interface GetListingDetailsInput {
  readonly brokerUrl: string;
  readonly forceRefresh?: boolean;
}

export interface GetListingDetailsOutput {
  readonly listing: ListingData;
  readonly cached: boolean;
}

/**
 * Tool 3: Get Property Photos
 */
export interface GetPropertyPhotosInput {
  readonly brokerUrl: string;
  readonly includeVirtualTour?: boolean;
}

export interface GetPropertyPhotosOutput {
  readonly photos: readonly {
    readonly url: string;
    readonly caption?: string;
    readonly order: number;
  }[];
  readonly virtualTourUrl?: string;
  readonly totalCount: number;
}

/**
 * Tool 4: Verify Property Status
 */
export interface VerifyPropertyStatusInput {
  readonly brokerUrl: string;
}

export interface VerifyPropertyStatusOutput {
  readonly status: PropertyStatus;
  readonly lastVerified: string;
  readonly statusHistory: readonly {
    readonly status: PropertyStatus;
    readonly date: string;
  }[];
}

/**
 * Tool 5: Get Comparable Sales
 */
export interface GetComparableSalesInput {
  readonly address: string;
  readonly city: string;
  readonly state: string;
  readonly radius?: number;
  readonly count?: number;
}

export interface GetComparableSalesOutput {
  readonly comparables: readonly ListingData[];
  readonly targetProperty: {
    readonly address: string;
    readonly city: string;
    readonly state: string;
  };
  readonly analysisDate: string;
}

/**
 * Tool 6: Calculate Investment Metrics
 */
export interface CalculateInvestmentMetricsInput {
  readonly brokerUrl: string;
  readonly downPaymentPercent?: number;
  readonly interestRate?: number;
  readonly loanTermYears?: number;
  readonly estimatedRent?: number;
}

export interface CalculateInvestmentMetricsOutput {
  readonly propertyPrice: number;
  readonly downPayment: number;
  readonly loanAmount: number;
  readonly monthlyMortgage: number;
  readonly monthlyRent: number;
  readonly capRate: number;
  readonly cashFlow: number;
  readonly cashOnCashReturn: number;
  readonly debtServiceCoverageRatio: number;
}

/**
 * Tool 7: Get School Information
 */
export interface GetSchoolInformationInput {
  readonly address: string;
  readonly city: string;
  readonly state: string;
  readonly zipCode: string;
}

export interface GetSchoolInformationOutput {
  readonly elementary?: SchoolInfo;
  readonly middle?: SchoolInfo;
  readonly high?: SchoolInfo;
  readonly district: string;
}

export interface SchoolInfo {
  readonly name: string;
  readonly rating?: number;
  readonly distance?: number;
  readonly grades: string;
  readonly enrollment?: number;
}

/**
 * Tool 8: Get Neighborhood Stats
 */
export interface GetNeighborhoodStatsInput {
  readonly city: string;
  readonly state: string;
  readonly neighborhood?: string;
}

export interface GetNeighborhoodStatsOutput {
  readonly medianPrice: number;
  readonly pricePerSqFt: number;
  readonly daysOnMarket: number;
  readonly activeListings: number;
  readonly soldLast30Days: number;
  readonly appreciation12Month: number;
  readonly walkScore?: number;
  readonly transitScore?: number;
  readonly demographics?: {
    readonly medianIncome?: number;
    readonly population?: number;
  };
}

/**
 * Tool 9: Monitor Price Changes
 */
export interface MonitorPriceChangesInput {
  readonly brokerUrls: readonly string[];
  readonly notifyOnChange?: boolean;
}

export interface MonitorPriceChangesOutput {
  readonly changes: readonly {
    readonly brokerUrl: string;
    readonly address: string;
    readonly oldPrice: number;
    readonly newPrice: number;
    readonly changePercent: number;
    readonly changeDate: string;
  }[];
  readonly totalMonitored: number;
}

/**
 * Tool 10: Bulk Property Lookup
 */
export interface BulkPropertyLookupInput {
  readonly addresses: readonly {
    readonly street: string;
    readonly city: string;
    readonly state: string;
    readonly zipCode?: string;
  }[];
  readonly includeDetails?: boolean;
}

export interface BulkPropertyLookupOutput {
  readonly results: readonly {
    readonly inputAddress: string;
    readonly found: boolean;
    readonly listing?: ListingData;
    readonly error?: string;
  }[];
  readonly successCount: number;
  readonly failureCount: number;
}

/**
 * Zod Schemas for all tool inputs/outputs
 */
export const SearchListingsInputSchema = z.object({
  city: z.string().min(1),
  state: z.string().length(2),
  minPrice: z.number().positive().optional(),
  maxPrice: z.number().positive().optional(),
  beds: z.number().nonnegative().optional(),
  baths: z.number().nonnegative().optional(),
  propertyType: PropertyTypeSchema.optional(),
  status: PropertyStatusSchema.optional(),
  limit: z.number().positive().max(100).optional()
});

export const SearchListingsOutputSchema = z.object({
  results: z.array(ListingSearchResultSchema).readonly(),
  totalCount: z.number().nonnegative(),
  searchParams: SearchListingsInputSchema,
  executionTime: z.number().nonnegative()
});

export const GetListingDetailsInputSchema = z.object({
  brokerUrl: z.string().url(),
  forceRefresh: z.boolean().optional()
});

export const GetListingDetailsOutputSchema = z.object({
  listing: ListingDataSchema,
  cached: z.boolean()
});

export const GetPropertyPhotosInputSchema = z.object({
  brokerUrl: z.string().url(),
  includeVirtualTour: z.boolean().optional()
});

export const GetPropertyPhotosOutputSchema = z.object({
  photos: z.array(z.object({
    url: z.string().url(),
    caption: z.string().optional(),
    order: z.number().nonnegative()
  })).readonly(),
  virtualTourUrl: z.string().url().optional(),
  totalCount: z.number().nonnegative()
});

export const VerifyPropertyStatusInputSchema = z.object({
  brokerUrl: z.string().url()
});

export const VerifyPropertyStatusOutputSchema = z.object({
  status: PropertyStatusSchema,
  lastVerified: z.string().datetime(),
  statusHistory: z.array(z.object({
    status: PropertyStatusSchema,
    date: z.string().datetime()
  })).readonly()
});

export const GetComparableSalesInputSchema = z.object({
  address: z.string().min(1),
  city: z.string().min(1),
  state: z.string().length(2),
  radius: z.number().positive().optional(),
  count: z.number().positive().max(20).optional()
});

export const GetComparableSalesOutputSchema = z.object({
  comparables: z.array(ListingDataSchema).readonly(),
  targetProperty: z.object({
    address: z.string().min(1),
    city: z.string().min(1),
    state: z.string().length(2)
  }),
  analysisDate: z.string().datetime()
});

export const SchoolInfoSchema = z.object({
  name: z.string().min(1),
  rating: z.number().min(0).max(10).optional(),
  distance: z.number().nonnegative().optional(),
  grades: z.string().min(1),
  enrollment: z.number().nonnegative().optional()
});

export const CalculateInvestmentMetricsInputSchema = z.object({
  brokerUrl: z.string().url(),
  downPaymentPercent: z.number().min(0).max(100).optional(),
  interestRate: z.number().positive().optional(),
  loanTermYears: z.number().positive().optional(),
  estimatedRent: z.number().nonnegative().optional()
});

export const CalculateInvestmentMetricsOutputSchema = z.object({
  propertyPrice: z.number().positive(),
  downPayment: z.number().nonnegative(),
  loanAmount: z.number().nonnegative(),
  monthlyMortgage: z.number().nonnegative(),
  monthlyRent: z.number().nonnegative(),
  capRate: z.number(),
  cashFlow: z.number(),
  cashOnCashReturn: z.number(),
  debtServiceCoverageRatio: z.number().nonnegative()
});

export const GetSchoolInformationInputSchema = z.object({
  address: z.string().min(1),
  city: z.string().min(1),
  state: z.string().length(2),
  zipCode: z.string().min(5)
});

export const GetSchoolInformationOutputSchema = z.object({
  elementary: SchoolInfoSchema.optional(),
  middle: SchoolInfoSchema.optional(),
  high: SchoolInfoSchema.optional(),
  district: z.string().min(1)
});

export const GetNeighborhoodStatsInputSchema = z.object({
  city: z.string().min(1),
  state: z.string().length(2),
  neighborhood: z.string().optional()
});

export const GetNeighborhoodStatsOutputSchema = z.object({
  medianPrice: z.number().positive(),
  pricePerSqFt: z.number().positive(),
  daysOnMarket: z.number().nonnegative(),
  activeListings: z.number().nonnegative(),
  soldLast30Days: z.number().nonnegative(),
  appreciation12Month: z.number(),
  walkScore: z.number().min(0).max(100).optional(),
  transitScore: z.number().min(0).max(100).optional(),
  demographics: z.object({
    medianIncome: z.number().nonnegative().optional(),
    population: z.number().nonnegative().optional()
  }).optional()
});

export const MonitorPriceChangesInputSchema = z.object({
  brokerUrls: z.array(z.string().url()).readonly(),
  notifyOnChange: z.boolean().optional()
});

export const MonitorPriceChangesOutputSchema = z.object({
  changes: z.array(z.object({
    brokerUrl: z.string().url(),
    address: z.string().min(1),
    oldPrice: z.number().positive(),
    newPrice: z.number().positive(),
    changePercent: z.number(),
    changeDate: z.string().datetime()
  })).readonly(),
  totalMonitored: z.number().nonnegative()
});

export const BulkPropertyLookupInputSchema = z.object({
  addresses: z.array(z.object({
    street: z.string().min(1),
    city: z.string().min(1),
    state: z.string().length(2),
    zipCode: z.string().optional()
  })).readonly(),
  includeDetails: z.boolean().optional()
});

export const BulkPropertyLookupOutputSchema = z.object({
  results: z.array(z.object({
    inputAddress: z.string().min(1),
    found: z.boolean(),
    listing: ListingDataSchema.optional(),
    error: z.string().optional()
  })).readonly(),
  successCount: z.number().nonnegative(),
  failureCount: z.number().nonnegative()
});
