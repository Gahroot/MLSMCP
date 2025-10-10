/**
 * Saved Searches Tools - Barrel Export
 * Centralized exports for all saved search tools
 */

export {
	createSavedSearch,
	CreateSavedSearchInputSchema,
	CreateSavedSearchOutputSchema,
	SearchCriteriaSchema,
	type CreateSavedSearchInput,
	type CreateSavedSearchOutput,
} from './create-saved-search.js';

export {
	listSavedSearches,
	ListSavedSearchesInputSchema,
	ListSavedSearchesOutputSchema,
	SavedSearchSummarySchema,
	type ListSavedSearchesInput,
	type ListSavedSearchesOutput,
	type SavedSearchSummary,
} from './list-saved-searches.js';

export {
	deleteSavedSearch,
	DeleteSavedSearchInputSchema,
	DeleteSavedSearchOutputSchema,
	SearchNotFoundError,
	UnauthorizedDeletionError,
	type DeleteSavedSearchInput,
	type DeleteSavedSearchOutput,
} from './delete-saved-search.js';

export {
	getNewListings,
	GetNewListingsInputSchema,
	GetNewListingsOutputSchema,
	type GetNewListingsInput,
	type GetNewListingsOutput,
} from './get-new-listings.js';
