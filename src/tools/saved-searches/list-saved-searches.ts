/**
 * List Saved Searches Tool
 * Retrieves all saved searches for a specific user
 */

import { z } from 'zod';
import { readSavedSearches } from '../../storage/saved-searches.js';
import { logger } from '../../utils/logger.js';
import { SearchCriteriaSchema } from './create-saved-search.js';

/**
 * Input schema for listing saved searches
 */
export const ListSavedSearchesInputSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
});

export type ListSavedSearchesInput = z.infer<typeof ListSavedSearchesInputSchema>;

/**
 * Saved search summary for list output
 */
export const SavedSearchSummarySchema = z.object({
  id: z.string().uuid(),
  userId: z.string().min(1),
  name: z.string().min(1),
  criteria: SearchCriteriaSchema,
  createdAt: z.string().datetime(),
  lastChecked: z.string().datetime().optional(),
  frequency: z.enum(['daily', 'weekly', 'instant']).optional(),
});

export type SavedSearchSummary = z.infer<typeof SavedSearchSummarySchema>;

/**
 * Output schema for listing saved searches
 */
export const ListSavedSearchesOutputSchema = z.object({
  userId: z.string().min(1),
  searches: z.array(SavedSearchSummarySchema),
  totalCount: z.number().nonnegative(),
});

export type ListSavedSearchesOutput = z.infer<typeof ListSavedSearchesOutputSchema>;

/**
 * List all saved searches for a user
 */
export async function listSavedSearches(
  input: ListSavedSearchesInput
): Promise<ListSavedSearchesOutput> {
  const validatedInput = ListSavedSearchesInputSchema.parse(input);

  const allSearches = await readSavedSearches();
  const userSearches = allSearches.filter(
    search => search.userId === validatedInput.userId
  );

  logger.info('Retrieved saved searches', {
    userId: validatedInput.userId,
    count: userSearches.length,
  });

  const searches = userSearches.map(search => {
    const result: SavedSearchSummary = {
      id: search.id,
      userId: search.userId,
      name: search.name,
      criteria: search.criteria,
      createdAt: search.createdAt,
      ...(search.lastChecked !== undefined && { lastChecked: search.lastChecked }),
      ...(search.frequency !== undefined && { frequency: search.frequency }),
    };
    return result;
  });

  return ListSavedSearchesOutputSchema.parse({
    userId: validatedInput.userId,
    searches,
    totalCount: searches.length,
  });
}
