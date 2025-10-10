/**
 * Type definitions for saved search functionality
 * Strict TypeScript with Zod validation schemas
 */

import { z } from 'zod';
import { PropertyStatusSchema, PropertyTypeSchema } from './listing.js';

/**
 * Search criteria for filtering listings
 */
export interface SearchCriteria {
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  minBeds?: number | undefined;
  maxBeds?: number | undefined;
  minBaths?: number | undefined;
  maxBaths?: number | undefined;
  minSqft?: number | undefined;
  maxSqft?: number | undefined;
  propertyTypes?: string[] | undefined;
  statuses?: string[] | undefined;
  cities?: string[] | undefined;
  zipCodes?: string[] | undefined;
  maxDaysOnMarket?: number | undefined;
}

/**
 * Saved search with metadata
 */
export interface SavedSearch {
  id: string;
  name: string;
  criteria: SearchCriteria;
  createdAt: string;
  lastRun?: string;
  newListingsCount: number;
}

/**
 * Zod schemas for runtime validation
 */
export const SearchCriteriaSchema = z.object({
  minPrice: z.number().positive().optional(),
  maxPrice: z.number().positive().optional(),
  minBeds: z.number().nonnegative().optional(),
  maxBeds: z.number().nonnegative().optional(),
  minBaths: z.number().nonnegative().optional(),
  maxBaths: z.number().nonnegative().optional(),
  minSqft: z.number().positive().optional(),
  maxSqft: z.number().positive().optional(),
  propertyTypes: z.array(PropertyTypeSchema).optional(),
  statuses: z.array(PropertyStatusSchema).optional(),
  cities: z.array(z.string().min(1)).optional(),
  zipCodes: z.array(z.string().min(5)).optional(),
  maxDaysOnMarket: z.number().nonnegative().optional(),
});

export const SavedSearchSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  criteria: SearchCriteriaSchema,
  createdAt: z.string().datetime(),
  lastRun: z.string().datetime().optional(),
  newListingsCount: z.number().nonnegative(),
});

/**
 * Type guard to validate SavedSearch at runtime
 */
export function isValidSavedSearch(data: unknown): data is SavedSearch {
  return SavedSearchSchema.safeParse(data).success;
}

/**
 * Parse and validate saved search with detailed error reporting
 */
export function parseSavedSearch(data: unknown): SavedSearch {
  return SavedSearchSchema.parse(data) as SavedSearch;
}
