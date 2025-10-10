/**
 * Get New Listings Tool
 * Retrieves new listings matching saved search criteria since a specific date
 */

import { z } from 'zod';
import { getSavedSearchById, updateLastChecked } from '../../storage/saved-searches.js';
import { logger } from '../../utils/logger.js';
import { ListingSearchResultSchema } from '../../types/listing.js';
import type { ListingSearchResult, PropertyType, PropertyStatus } from '../../types/listing.js';
import type { SearchCriteria } from '../../types/index.js';

/**
 * Input schema for getting new listings
 */
export const GetNewListingsInputSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  searchId: z.string().uuid('Invalid search ID format'),
  sinceDate: z.string().datetime().optional(),
  limit: z.number().positive().max(100).default(50),
});

export type GetNewListingsInput = z.infer<typeof GetNewListingsInputSchema>;

/**
 * Output schema for new listings
 */
export const GetNewListingsOutputSchema = z.object({
  searchId: z.string().uuid(),
  searchName: z.string().min(1),
  listings: z.array(ListingSearchResultSchema),
  totalCount: z.number().nonnegative(),
  sinceDate: z.string().datetime(),
  lastChecked: z.string().datetime(),
  criteria: z.object({
    location: z.string().optional(),
    minPrice: z.number().optional(),
    maxPrice: z.number().optional(),
    beds: z.number().optional(),
    baths: z.number().optional(),
    propertyType: z.string().optional(),
    status: z.string().optional(),
  }),
});

export type GetNewListingsOutput = z.infer<typeof GetNewListingsOutputSchema>;

/**
 * Custom error for search not found
 */
export class SearchNotFoundError extends Error {
  constructor(searchId: string) {
    super(`Saved search not found: ${searchId}`);
    this.name = 'SearchNotFoundError';
  }
}

/**
 * Custom error for unauthorized access
 */
export class UnauthorizedAccessError extends Error {
  constructor(searchId: string, userId: string) {
    super(`User ${userId} not authorized to access search ${searchId}`);
    this.name = 'UnauthorizedAccessError';
  }
}

/**
 * Type predicate to validate listing matches criteria
 */
function matchesCriteria(
  listing: ListingSearchResult,
  criteria: SearchCriteria
): boolean {
  if (criteria.minPrice !== undefined && listing.price < criteria.minPrice) {
    return false;
  }

  if (criteria.maxPrice !== undefined && listing.price > criteria.maxPrice) {
    return false;
  }

  if (criteria.beds !== undefined && listing.beds < criteria.beds) {
    return false;
  }

  if (criteria.baths !== undefined && listing.baths < criteria.baths) {
    return false;
  }

  if (criteria.propertyType !== undefined) {
    const typeMapping: Record<string, PropertyType> = {
      'house': 'Single Family',
      'condo': 'Condo',
      'townhouse': 'Townhouse',
      'multifamily': 'Multi-Family',
      'land': 'Land',
      'commercial': 'Commercial',
    };
    const mappedType = typeMapping[criteria.propertyType];
    if (mappedType !== undefined && listing.propertyType !== mappedType) {
      return false;
    }
  }

  if (criteria.status !== undefined) {
    const statusMapping: Record<string, string> = {
      'active': 'Active',
      'pending': 'Pending',
      'sold': 'Sold',
      'off-market': 'Off Market',
    };
    const mappedStatus = statusMapping[criteria.status];
    if (mappedStatus !== undefined && listing.status !== mappedStatus) {
      return false;
    }
  }

  if (criteria.location !== undefined) {
    const locationLower = criteria.location.toLowerCase();
    const addressMatch = listing.address.toLowerCase().includes(locationLower);
    const cityMatch = listing.city.toLowerCase().includes(locationLower);
    const stateMatch = listing.state.toLowerCase().includes(locationLower);
    const zipMatch = listing.zipCode.toLowerCase().includes(locationLower);

    if (!addressMatch && !cityMatch && !stateMatch && !zipMatch) {
      return false;
    }
  }

  return true;
}

/**
 * Type predicate to validate listing is new since date
 */
function isNewSinceDate(
  listing: ListingSearchResult,
  sinceDate: string
): boolean {
  if (listing.daysOnMarket === undefined) {
    return true;
  }

  const sinceDateObj = new Date(sinceDate);
  const listingDate = new Date();
  listingDate.setDate(listingDate.getDate() - listing.daysOnMarket);

  return listingDate >= sinceDateObj;
}

/**
 * Get new listings matching saved search criteria since specified date
 */
export async function getNewListings(
  input: GetNewListingsInput,
  mockListings?: ListingSearchResult[]
): Promise<GetNewListingsOutput> {
  const validatedInput = GetNewListingsInputSchema.parse(input);

  const savedSearch = await getSavedSearchById(validatedInput.searchId);

  if (savedSearch === undefined) {
    logger.warn('Attempted to get listings for non-existent search', {
      searchId: validatedInput.searchId,
      userId: validatedInput.userId,
    });

    throw new SearchNotFoundError(validatedInput.searchId);
  }

  if (savedSearch.userId !== validatedInput.userId) {
    logger.warn('Unauthorized access attempt', {
      searchId: validatedInput.searchId,
      requestingUserId: validatedInput.userId,
      ownerUserId: savedSearch.userId,
    });

    throw new UnauthorizedAccessError(validatedInput.searchId, validatedInput.userId);
  }

  const sinceDate = validatedInput.sinceDate ?? savedSearch.lastChecked ?? savedSearch.createdAt;
  const now = new Date().toISOString();

  const allListings = mockListings ?? [];

  const matchingListings = allListings
    .filter(listing => matchesCriteria(listing, savedSearch.criteria))
    .filter(listing => isNewSinceDate(listing, sinceDate))
    .slice(0, validatedInput.limit);

  await updateLastChecked(validatedInput.searchId, now);

  logger.info('Retrieved new listings for saved search', {
    searchId: validatedInput.searchId,
    userId: validatedInput.userId,
    matchingCount: matchingListings.length,
    sinceDate,
  });

  return GetNewListingsOutputSchema.parse({
    searchId: savedSearch.id,
    searchName: savedSearch.name,
    listings: matchingListings,
    totalCount: matchingListings.length,
    sinceDate,
    lastChecked: now,
    criteria: {
      location: savedSearch.criteria.location,
      minPrice: savedSearch.criteria.minPrice,
      maxPrice: savedSearch.criteria.maxPrice,
      beds: savedSearch.criteria.beds,
      baths: savedSearch.criteria.baths,
      propertyType: savedSearch.criteria.propertyType,
      status: savedSearch.criteria.status,
    },
  });
}
