/**
 * Delete Saved Search Tool
 * Removes a saved search by ID with proper error handling
 */

import { z } from 'zod';
import { deleteSavedSearch as storageDeletion, getSavedSearchById } from '../../storage/saved-searches.js';
import { logger } from '../../utils/logger.js';

/**
 * Input schema for deleting a saved search
 */
export const DeleteSavedSearchInputSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  searchId: z.string().uuid('Invalid search ID format'),
});

export type DeleteSavedSearchInput = z.infer<typeof DeleteSavedSearchInputSchema>;

/**
 * Output schema for saved search deletion
 */
export const DeleteSavedSearchOutputSchema = z.object({
  searchId: z.string().uuid(),
  deleted: z.boolean(),
  message: z.string(),
});

export type DeleteSavedSearchOutput = z.infer<typeof DeleteSavedSearchOutputSchema>;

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
 * Custom error for unauthorized deletion
 */
export class UnauthorizedDeletionError extends Error {
  constructor(searchId: string, userId: string) {
    super(`User ${userId} not authorized to delete search ${searchId}`);
    this.name = 'UnauthorizedDeletionError';
  }
}

/**
 * Delete a saved search by ID with ownership verification
 */
export async function deleteSavedSearch(
  input: DeleteSavedSearchInput
): Promise<DeleteSavedSearchOutput> {
  const validatedInput = DeleteSavedSearchInputSchema.parse(input);

  const existingSearch = await getSavedSearchById(validatedInput.searchId);

  if (existingSearch === undefined) {
    logger.warn('Attempted to delete non-existent search', {
      searchId: validatedInput.searchId,
      userId: validatedInput.userId,
    });

    throw new SearchNotFoundError(validatedInput.searchId);
  }

  if (existingSearch.userId !== validatedInput.userId) {
    logger.warn('Unauthorized deletion attempt', {
      searchId: validatedInput.searchId,
      requestingUserId: validatedInput.userId,
      ownerUserId: existingSearch.userId,
    });

    throw new UnauthorizedDeletionError(validatedInput.searchId, validatedInput.userId);
  }

  const deleted = await storageDeletion(validatedInput.searchId);

  if (!deleted) {
    logger.error('Deletion failed unexpectedly', {
      searchId: validatedInput.searchId,
      userId: validatedInput.userId,
    });

    throw new Error('Failed to delete saved search');
  }

  logger.info('Saved search deleted', {
    searchId: validatedInput.searchId,
    userId: validatedInput.userId,
    searchName: existingSearch.name,
  });

  return DeleteSavedSearchOutputSchema.parse({
    searchId: validatedInput.searchId,
    deleted: true,
    message: `Saved search "${existingSearch.name}" deleted successfully`,
  });
}
