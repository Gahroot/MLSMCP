/**
 * Create Saved Search Tool
 * Saves search criteria with name and filters for future monitoring
 */

import { z } from 'zod';
import { randomUUID } from 'crypto';
import { addSavedSearch } from '../../storage/saved-searches.js';
import { logger } from '../../utils/logger.js';
import type { SearchCriteria, SavedSearch } from '../../types/index.js';

/**
 * Zod schema for search criteria validation
 */
export const SearchCriteriaSchema = z.object({
  location: z.string().min(1).optional(),
  minPrice: z.number().positive().optional(),
  maxPrice: z.number().positive().optional(),
  beds: z.number().nonnegative().optional(),
  baths: z.number().nonnegative().optional(),
  propertyType: z.enum([
    'house',
    'condo',
    'land',
    'townhouse',
    'multifamily',
    'commercial',
  ]).optional(),
  status: z.enum(['active', 'pending', 'sold', 'off-market']).optional(),
  polygon: z.array(z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  })).optional(),
  radius: z.object({
    center: z.object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    }),
    miles: z.number().positive(),
  }).optional(),
});

/**
 * Input schema for creating a saved search
 */
export const CreateSavedSearchInputSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  name: z.string().min(1, 'Search name is required').max(100, 'Search name too long'),
  criteria: SearchCriteriaSchema,
  frequency: z.enum(['daily', 'weekly', 'instant']).optional(),
});

export type CreateSavedSearchInput = z.infer<typeof CreateSavedSearchInputSchema>;

/**
 * Output schema for saved search creation
 */
export const CreateSavedSearchOutputSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().min(1),
  name: z.string().min(1),
  criteria: SearchCriteriaSchema,
  createdAt: z.string().datetime(),
  frequency: z.enum(['daily', 'weekly', 'instant']).optional(),
  success: z.boolean(),
  message: z.string(),
});

export type CreateSavedSearchOutput = z.infer<typeof CreateSavedSearchOutputSchema>;

/**
 * Create a new saved search for monitoring
 */
export async function createSavedSearch(
  input: CreateSavedSearchInput
): Promise<CreateSavedSearchOutput> {
  const validatedInput = CreateSavedSearchInputSchema.parse(input);

  if (Object.keys(validatedInput.criteria).length === 0) {
    logger.warn('Attempted to create saved search with empty criteria', {
      userId: validatedInput.userId,
      name: validatedInput.name,
    });

    throw new Error('Search criteria cannot be empty');
  }

  const searchId = randomUUID();
  const now = new Date().toISOString();

  const savedSearch: SavedSearch = {
    id: searchId,
    userId: validatedInput.userId,
    name: validatedInput.name,
    criteria: validatedInput.criteria as SearchCriteria,
    createdAt: now,
    ...(validatedInput.frequency !== undefined && { frequency: validatedInput.frequency }),
  };

  await addSavedSearch(savedSearch);

  logger.info('Saved search created', {
    searchId,
    userId: validatedInput.userId,
    name: validatedInput.name,
    criteriaKeys: Object.keys(validatedInput.criteria),
  });

  return CreateSavedSearchOutputSchema.parse({
    id: searchId,
    userId: validatedInput.userId,
    name: validatedInput.name,
    criteria: validatedInput.criteria,
    createdAt: now,
    ...(validatedInput.frequency !== undefined && { frequency: validatedInput.frequency }),
    success: true,
    message: 'Saved search created successfully',
  });
}
